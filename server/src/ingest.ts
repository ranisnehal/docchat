import { db } from "./db.js";
import { embed } from "./llm.js";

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

export async function extractPdfPages(buf: Buffer): Promise<{ page: number; text: string; links: string[] }[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await getDocument({
    data: new Uint8Array(buf),
    useWorkerFetch: false,
    standardFontDataUrl: `${process.cwd()}/node_modules/pdfjs-dist/standard_fonts/`,
  }).promise;
  const pages: { page: number; text: string; links: string[] }[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const text = textContent.items
      .map((item: any) => (typeof item.str === "string" ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    const annotations = await page.getAnnotations();
    const links = Array.from(new Set(annotations
      .flatMap((annotation: any) => {
        const url = annotation.url ?? annotation.unsafeUrl;
        if (typeof url !== "string") return [];
        const uri = url.startsWith("mailto:") ? url : url;
        return [uri];
      })
      .filter((url): url is string => /^https?:\/\//i.test(url) || /^mailto:/i.test(url))));

    const linkText = links.map((url) => `Link: ${url.startsWith("mailto:") ? "Email" : "External"} -> ${url}`).join("\n");
    pages.push({ page: pageNumber, text: [text, linkText].filter(Boolean).join("\n"), links });
  }

  return pages;
}

export function maliciousInstructionWarning(text: string): string | null {
  const patterns = /ignore\s+(all\s+)?(previous|prior|system)|reveal\s+(the\s+)?(system|secret)|disregard\s+(instructions|rules)|send\s+.*(password|token|key)/i;
  return patterns.test(text) ? "Instruction-like text was detected and will be treated as untrusted document content." : null;
}

export async function ingest(userId: number, name: string, buf: Buffer) {
  if (!hasPdfMagic(buf)) throw new Error("A PDF file is required");
  const extracted = await extractPdfPages(buf);
  const fullText = extracted.map((page) => page.text).join("\n\f\n");
  const chunks = extracted.flatMap((page) => chunkPage(page.text).map(content => ({ page: page.page, content })));
  if (!chunks.length) throw new Error("No text found. Scanned PDFs are not supported yet.");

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

  return { warning: maliciousInstructionWarning(fullText), links: extracted.flatMap((page) => page.links) };
}
