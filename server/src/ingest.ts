import { execFile } from "node:child_process";
import { db } from "./db.js";
import { embed } from "./llm.js";

// -layout keeps table columns aligned
const pdfText = (buf: Buffer) => new Promise<string>((res, rej) => {
  const p = execFile("pdftotext", ["-layout", "-", "-"], { maxBuffer: 20e6, timeout: 30_000 },
    (e, out) => (e ? rej(new Error("Could not read this PDF")) : res(out)));
  p.stdin?.on("error", () => {});
  p.stdin?.end(buf);
});

export function hasPdfMagic(buf: Buffer): boolean {
  return buf.subarray(0, 5).toString("ascii") === "%PDF-";
}

export function chunkPage(text: string, size = 1500): string[] {
  const out: string[] = [];
  let cur = "";
  for (const line of text.split("\n")) {
    const pieces = line.match(new RegExp(`.{1,${size}}`, "gs")) ?? [""];
    for (const piece of pieces) {
      const separator = cur && !cur.endsWith("\n") ? "\n" : "";
      if (cur.length + separator.length + piece.length > size && cur) {
        out.push(cur.trim());
        cur = piece;
      } else {
        cur += separator + piece;
      }
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter((chunk) => chunk.length > 0);
}

export async function ingest(userId: number, name: string, buf: Buffer) {
  if (!hasPdfMagic(buf)) throw new Error("A PDF file is required");
  const pages = (await pdfText(buf)).split("\f");
  const chunks = pages.flatMap((t, i) => chunkPage(t).map(content => ({ page: i + 1, content })));
  if (!chunks.length) throw new Error("No text found. Scanned PDFs are not supported yet.");
  // Embed first: if this fails, the old version stays intact
  const vectors = await embed(chunks.map(c => `${name}\n${c.content}`));
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock($1, hashtext($2))", [userId, name]);
    await c.query("DELETE FROM documents WHERE user_id=$1 AND name=$2", [userId, name]);
    const { rows } = await c.query("INSERT INTO documents(user_id,name) VALUES($1,$2) RETURNING id", [userId, name]);
    for (let i = 0; i < chunks.length; i++)
      await c.query("INSERT INTO chunks(document_id,page,content,embedding) VALUES($1,$2,$3,$4)",
        [rows[0].id, chunks[i].page, chunks[i].content, vectors[i]]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; }
  finally { c.release(); }
}
