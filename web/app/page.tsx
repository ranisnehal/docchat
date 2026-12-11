import Studio from "./Studio";

export default function Page() {
  return <Studio />;
}

/* Legacy implementation retained in Git history.
"use client";

import { useEffect, useState, type FormEvent } from "react";

type Doc = { id: number; name: string; uploaded_at: string };
type Claim = { text: string; quote: string; file: string; page: number };
type Turn = { q: string; found: boolean; claims: Claim[]; reason?: string };

export default function Page() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  async function api(path: string, init?: RequestInit) {
    const response = await fetch(`/api${path}`, init);
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      setDocs(null);
      setSelected([]);
      setTurns([]);
    }
    if (!response.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
    return data;
  }

  const json = (body: object) => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  async function load() {
    const next = await api("/documents") as Doc[];
    setDocs(next);
    setSelected((current) => current.filter((id) => next.some((doc) => doc.id === id)));
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError("");
    try { await action(); } catch (caught) { setError((caught as Error).message); }
    finally { setBusy(""); }
  }

  useEffect(() => { load().catch(() => {}); }, []);

  function auth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const mode = submitter?.getAttribute("value") ?? "login";
    run("Signing in", async () => {
      await api(`/auth/${mode}`, json({ email: form.get("email"), password: form.get("password") }));
      await load();
    });
  }

  function upload(file?: File) {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    run("Reading and indexing PDF", async () => {
      await api("/documents", { method: "POST", body });
      setTurns([]);
      await load();
    });
  }

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const question = String(new FormData(form).get("q") ?? "").trim();
    if (!question) return;
    run("Verifying answer", async () => {
      const answer = await api("/ask", json({
        question,
        documentIds: selected.length ? selected : null,
      }));
      setTurns((current) => [...current, { q: question, ...answer }]);
      form.reset();
    });
  }

  function toggleDocument(id: number) {
    setSelected((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id]);
  }

  async function copySource(claim: Claim, key: string) {
    await navigator.clipboard.writeText(`“${claim.quote}” — ${claim.file}, page ${claim.page}`);
    setCopied(key);
    window.setTimeout(() => setCopied(""), 1500);
  }

  const status = <p role="status" className={error ? "text-sm text-rose-700" : "text-sm text-slate-500"}>
    {error || (busy && `${busy}…`)}
  </p>;

  if (!docs) return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_#eef2ff,_#f8fafc_45%)]">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-6 py-12 md:grid-cols-2">
        <section className="space-y-6">
          <div className="inline-flex rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold tracking-wide text-indigo-700">PRIVATE RAG WORKSPACE</div>
          <h1 className="text-5xl font-semibold leading-tight text-slate-950">Answers from your documents.<br /><span className="text-indigo-700">Proof included.</span></h1>
          <p className="max-w-xl text-lg text-slate-600">Upload PDFs and ask questions with strict user isolation, exact quote verification, and automatic refusal when evidence is missing.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {["User-isolated retrieval", "Quote-verified claims", "Old versions removed"].map((item) => (
              <div key={item} className="rounded-2xl border border-white bg-white/80 p-4 text-sm font-medium text-slate-700 shadow-sm">{item}</div>
            ))}
          </div>
        </section>
        <form onSubmit={auth} className="mx-auto w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/50">
          <div><p className="text-sm font-semibold text-indigo-700">DocChat</p><h2 className="mt-1 text-2xl font-semibold text-slate-950">Welcome to your workspace</h2></div>
          <label className="block text-sm font-medium text-slate-700">Email<input name="email" type="email" required placeholder="you@example.com" className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" /></label>
          <label className="block text-sm font-medium text-slate-700">Password<input name="password" type="password" required minLength={8} placeholder="Minimum 8 characters" className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" /></label>
          <div className="flex gap-3"><button value="login" className="flex-1 rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white disabled:opacity-50" disabled={!!busy}>Log in</button><button value="signup" className="rounded-xl border border-slate-300 px-4 py-3 font-semibold text-slate-700 disabled:opacity-50" disabled={!!busy}>Sign up</button></div>
          {status}
        </form>
      </div>
    </main>
  );

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4"><div><p className="font-semibold text-slate-950">DocChat</p><p className="text-xs text-slate-500">Evidence-first document intelligence</p></div><button className="text-sm font-medium text-slate-600 hover:text-slate-950" onClick={() => run("Logging out", async () => { await api("/auth/logout", { method: "POST" }); setDocs(null); setSelected([]); setTurns([]); })}>Log out</button></div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-950">Documents</h2>
            <label className="mt-3 block cursor-pointer rounded-xl border border-dashed border-indigo-300 bg-indigo-50/60 p-4 text-sm font-medium text-indigo-800">Upload PDF<input type="file" accept="application/pdf" className="sr-only" disabled={!!busy} onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between"><h2 className="font-semibold text-slate-950">Ask scope</h2>
{selected.length > 0 && <button className="text-xs text-indigo-700 underline" onClick={() => setSelected([])}>Clear</button>}</div>
            <p className="mt-1 text-xs text-slate-500">No selection searches every document you own.</p>
            <div className="mt-3 space-y-2">
              {docs.map((doc) => <label key={doc.id} className="flex cursor-pointer items-start gap-2 rounded-lg p-2 hover:bg-slate-50"><input type="checkbox" checked={selected.includes(doc.id)} onChange={() => toggleDocument(doc.id)} className="mt-1 accent-indigo-700" /><span className="min-w-0"><span className="block break-words text-sm font-medium text-slate-800">{doc.name}</span><span className="text-xs text-slate-400">Updated {new Date(doc.uploaded_at).toLocaleDateString()}</span></span></label>)}
              {!docs.length && <p className="text-sm text-slate-500">Upload a PDF to begin.</p>}
            </div>
          </section>
          <div className="space-y-2">{docs.map((doc) => <div key={`delete-${doc.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2"><span className="truncate text-sm text-slate-700" title={doc.name}>{doc.name}</span><button className="text-xs font-semibold text-rose-700" disabled={!!busy} onClick={() => { if (confirm(`Permanently delete ${doc.name}?`)) run("Deleting", async () => { await api(`/documents/${doc.id}`, { method: "DELETE" }); setSelected((current) => current.filter((id) => id !== doc.id)); setTurns([]); await load(); }); }}>Delete</button></div>)}</div>
        </aside>
        <section className="min-w-0 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{selected.length ? `Searching ${selected.length} selected document${selected.length === 1 ? "" : "s"}` : `Searching all ${docs.length} document${docs.length === 1 ? "" : "s"} in your private workspace`}</p>
          </div>
          {!turns.length && <div className="grid min-h-72 place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><div><p className="text-lg font-semibold text-slate-800">Ask with confidence</p><p className="mt-2 max-w-md text-sm text-slate-500">Every answer is checked against exact document text. If the evidence is weak or missing, DocChat refuses.</p></div></div>}
          <div className="space-y-4">{turns.map((turn, turnIndex) => <article key={turnIndex} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-slate-950">{turn.q}</h2>{!turn.found ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="text-sm font-semibold text-amber-900">Answer refused</p><p className="mt-1 text-sm text-amber-800">{turn.reason ?? "I couldn’t find an answer supported by exact source text."}</p></div> : <div className="mt-4 space-y-3">{turn.claims.map((claim, claimIndex) => { const key = `${turnIndex}-${claimIndex}`; return <div id={`source-${key}`} key={key} className="rounded-xl border border-slate-200 p-4 transition hover:border-indigo-300"><p className="font-medium text-slate-900">{claim.text}</p><blockquote className="mt-3 border-l-4 border-indigo-300 bg-indigo-50/60 py-3 pl-4 text-sm leading-6 text-slate-700"><mark className="bg-amber-200/70 text-slate-900">{claim.quote}</mark></blockquote><div className="mt-3 flex items-center justify-between gap-3"><button onClick={() => document.getElementById(`source-${key}`)?.scrollIntoView({ behavior: "smooth", block: "center" })} className="text-left text-xs font-semibold text-indigo-700">{claim.file} · page {claim.page}</button><button onClick={() => copySource(claim, key)} className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600">{copied === key ? "Copied" : "Copy evidence"}</button></div></div>; })}</div>}</article>)}</div>
          <form onSubmit={ask} className="sticky bottom-5 flex gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-lg"><input name="q" required maxLength={1000} placeholder="Ask a question about the selected documents" className="min-w-0 flex-1 rounded-xl px-4 py-3 outline-none placeholder:text-slate-400" /><button disabled={!!busy || !docs.length} className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white disabled:opacity-50">Ask</button></form>
          {status}
        </section>
      </div>
    </main>
  );
}
*/
