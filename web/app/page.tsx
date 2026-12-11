"use client";
import { useEffect, useState, type FormEvent } from "react";

type Doc = { id: number; name: string; uploaded_at: string };
type Claim = { text: string; quote: string; file: string; page: number };
type Turn = { q: string; found: boolean; claims: Claim[] };

const input = "w-full rounded border border-slate-300 bg-white px-3 py-2";
const button = "rounded bg-indigo-700 px-4 py-2 text-white disabled:opacity-50";

export default function Page() {
  const [docs, setDocs] = useState<Doc[] | null>(null); // null = signed out
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function api(path: string, init?: RequestInit) {
    const r = await fetch(`/api${path}`, init);
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { setDocs(null); setTurns([]); }
    if (!r.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
    return data;
  }
  const json = (body: object) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const load = async () => setDocs(await api("/documents"));
  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label); setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); }
    setBusy("");
  }
  useEffect(() => { load().catch(() => {}); }, []);

  function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mode = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
    run("Signing in", async () => {
      await api(`/auth/${mode}`, json({ email: f.get("email"), password: f.get("password") }));
      await load();
    });
  }
  function upload(file?: File) {
    if (!file) return;
    const body = new FormData(); body.append("file", file);
    run("Reading your document", async () => {
      await api("/documents", { method: "POST", body });
      setTurns([]); await load();
    });
  }
  function ask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const q = String(new FormData(form).get("q")).trim();
    if (!q) return;
    run("Checking your documents", async () => {
      const a = await api("/ask", json({ question: q }));
      setTurns(t => [...t, { q, ...a }]); form.reset();
    });
  }

  const status = <p role="status" className={error ? "text-red-700" : "text-slate-500"}>{error || (busy && `${busy}…`)}</p>;

  if (!docs) return (
    <main className="mx-auto max-w-sm space-y-4 p-6 pt-24">
      <h1 className="text-3xl font-semibold">DocChat</h1>
      <p>Ask your documents. See the exact line behind every answer.</p>
      <form onSubmit={auth} className="space-y-3">
        <input name="email" type="email" required placeholder="Email" className={input} />
        <input name="password" type="password" required minLength={8} placeholder="Password (8+ characters)" className={input} />
        <button value="login" className={button} disabled={!!busy}>Log in</button>{" "}
        <button value="signup" className="px-3 py-2 underline" disabled={!!busy}>Sign up</button>
      </form>
      {status}
    </main>
  );

  return (
    <main className="mx-auto grid max-w-5xl gap-8 p-6 md:grid-cols-[16rem_1fr]">
      <aside className="space-y-4">
        <h1 className="text-xl font-semibold">DocChat</h1>
        <label className="block text-sm">Upload a PDF (same name replaces the old one)
          <input type="file" accept="application/pdf" disabled={!!busy} className="mt-2 w-full"
            onChange={e => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <ul className="space-y-2">
          {docs.map(d => (
            <li key={d.id} className="border-b border-slate-200 pb-2 text-sm">
              <p className="break-words">{d.name}</p>
              <p className="text-slate-500">{new Date(d.uploaded_at).toLocaleString()}</p>
              <button className="text-red-700 underline" disabled={!!busy} onClick={() => {
                if (confirm(`Delete ${d.name}?`)) run("Deleting", async () => {
                  await api(`/documents/${d.id}`, { method: "DELETE" }); setTurns([]); await load();
                });
              }}>Delete</button>
            </li>
          ))}
        </ul>
        <button className="text-sm underline" onClick={() => run("Logging out", async () => {
          await api("/auth/logout", { method: "POST" }); setDocs(null); setTurns([]);
        })}>Log out</button>
      </aside>
      <section className="space-y-6">
        {!turns.length && <p className="text-slate-500">{docs.length ? "Ask a question about your documents." : "Upload a PDF to start."}</p>}
        {turns.map((t, i) => (
          <article key={i} className="space-y-3">
            <h2 className="font-semibold">{t.q}</h2>
            {!t.found && <p>I couldn’t find a verifiable answer in your documents. Try naming the term or section.</p>}
            {t.claims.map((c, j) => (
              <div key={j}>
                <p>{c.text}</p>
                <blockquote className="mt-1 whitespace-pre-wrap font-serif text-sm"><mark className="bg-yellow-200">{c.quote}</mark></blockquote>
                <p className="text-sm text-slate-500">{c.file}, page {c.page}</p>
              </div>
            ))}
          </article>
        ))}
        <form onSubmit={ask} className="flex gap-2">
          <input name="q" placeholder="Ask a question" maxLength={1000} className={input} />
          <button className={button} disabled={!!busy || !docs.length}>Ask</button>
        </form>
        {status}
      </section>
    </main>
  );
}
