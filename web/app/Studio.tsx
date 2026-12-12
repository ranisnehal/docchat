"use client";

import { useEffect, useRef, useState, type FormEvent, type DragEvent, type ReactNode } from "react";

type Doc = { id: number; name: string; uploaded_at: string };
type Evidence = { quote: string; file: string; page: number };
type Turn = {
  q: string;
  found: boolean;
  answer?: string;
  evidence?: Evidence[];
  reason?: string;
  searched?: number;
  verified?: number;
  partial?: boolean;
};

function Icon({ name, size = 18 }: { name: "grid" | "folder" | "chat" | "upload" | "trash" | "logout" | "copy" | "lock" | "arrow" | "file" | "check"; size?: number }) {
  const paths: Record<string, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
    folder: <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/>,
    chat: <path d="M21 12a8 8 0 0 1-8 8H8l-5 2 1.7-5A8 8 0 1 1 21 12Z"/>,
    upload: <><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/></>,
    trash: <><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="m6 7 1 13h10l1-13"/></>,
    logout: <><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
    lock: <><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
    arrow: <><path d="M5 12h14"/><path d="m14 7 5 5-5 5"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16h16V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export default function Studio() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [dragging, setDragging] = useState(false);
  const [activeNav, setActiveNav] = useState("chat");
  const [showLibrary, setShowLibrary] = useState(false);
  const [uploadWarning, setUploadWarning] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  async function api(path: string, init?: RequestInit) {
    const response = await fetch(`/api${path}`, init);
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) { setDocs(null); setSelected([]); setTurns([]); }
    if (!response.ok) throw new Error(data.error ?? "Something went wrong.");
    return data;
  }

  const json = (body: object) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  async function load() {
    const next = await api("/documents") as Doc[];
    setDocs(next);
    setSelected((current) => current.filter((id) => next.some((doc) => doc.id === id)));
  }
  async function run(label: string, action: () => Promise<void>) {
    setBusy(label); setError("");
    try { await action(); } catch (caught) { setError((caught as Error).message); }
    finally { setBusy(""); }
  }
  useEffect(() => { load().catch(() => {}); }, []);

  function auth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const mode = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ?? "login";
    run(mode === "login" ? "Signing in" : "Creating account", async () => {
      await api(`/auth/${mode}`, json({ email: form.get("email"), password: form.get("password") }));
      await load();
    });
  }

  function upload(file?: File) {
    if (!file) return;
    if (file.type !== "application/pdf") { setError("Please choose a PDF document."); return; }
    if (file.size > 15 * 1024 * 1024) { setError("PDFs must be smaller than 15 MB."); return; }
    const body = new FormData(); body.append("file", file);
    run("Reading & indexing", async () => {
      setUploadWarning("");
      const uploadResult = await api("/documents", { method: "POST", body });
      if (uploadResult.warning) setUploadWarning(uploadResult.warning);
      setTurns([]); setActiveNav("chat"); setShowLibrary(false); await load();
    });
  }

  function drop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault(); setDragging(false); upload(event.dataTransfer.files[0]);
  }

  function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const question = String(new FormData(form).get("q") ?? "").trim();
    if (!question) return;
    run("Checking evidence", async () => {
      const answer = await api("/ask", json({ question, documentIds: selected.length ? selected : null }));
      setTurns((current) => [...current, { q: question, ...answer }]); form.reset();
    });
  }

  async function copySource(evidence: Evidence, key: string) {
    await navigator.clipboard.writeText(`“${evidence.quote}” — ${evidence.file}, page ${evidence.page}`);
    setCopied(key); window.setTimeout(() => setCopied(""), 1500);
  }

  const verifiedAnswers = turns.filter((turn) => turn.found).length;
  const verifiedClaims = turns.reduce((count, turn) => count + (turn.found ? (turn.evidence?.length ?? 0) : 0), 0);

  if (!docs) return (
    <main className="auth-shell min-h-screen selection:bg-emerald-200 selection:text-emerald-950">
      <section className="auth-brand">
        <div className="brand-lockup"><div className="brand-mark"><Icon name="file" size={20}/></div><span>LEXORA</span></div>
        <div className="auth-showcase">
          <div className="eyebrow"><span></span> Evidence intelligence</div>
          <h1>Turn documents into <em>decisions.</em></h1>
          <p>Private, source-verified answers from the knowledge you own.</p>
          <div className="proof-stack">
            <div className="proof-card proof-a"><div className="proof-icon"><Icon name="lock"/></div><div><b>Private by default</b><span>Your documents stay isolated</span></div></div>
            <div className="proof-card proof-b"><div className="proof-icon"><Icon name="check"/></div><div><b>Evidence on every claim</b><span>Quotes verified against source text</span></div></div>
          </div>
        </div>
        <div className="auth-foot">Built for responsible AI · 2026</div>
      </section>
      <section className="auth-panel">
        <form onSubmit={auth} className="auth-form">
          <div className="auth-heading"><p>WELCOME BACK</p><h2>Access your workspace</h2></div>
          <label>Email address<input name="email" type="email" required placeholder="you@company.com" /></label>
          <label>Password<div className="password-wrap"><input name="password" type="password" required minLength={8} placeholder="At least 8 characters"/><Icon name="lock" size={16}/></div></label>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-auth" value="login" disabled={!!busy}><span>{busy || "Continue"}</span><Icon name="arrow"/></button>
          <button className="secondary-auth" value="signup" disabled={!!busy}>Create a private workspace</button>
        </form>
        <div className="demo-card"><div><span>DEMO ACCOUNT</span><b>demo@lexora.app</b><small>Password: LexoraDemo123!</small></div><button type="button" onClick={() => { const form = document.querySelector<HTMLFormElement>(".auth-form"); if (form) { const email = form.elements.namedItem("email") as HTMLInputElement; const password = form.elements.namedItem("password") as HTMLInputElement; email.value = "demo@lexora.app"; password.value = "LexoraDemo123!"; } }}>Use demo</button></div>
      </section>
    </main>
  );

  return (
    <main className="workspace-shell min-h-screen antialiased selection:bg-emerald-200 selection:text-emerald-950">
      <aside className="rail">
        <div className="rail-brand"><div className="brand-mark small"><Icon name="grid" size={17}/></div><span>LEXORA</span></div>
        <nav>
          <button className={activeNav === "chat" ? "active" : ""} onClick={() => setActiveNav("chat") }><Icon name="chat"/><span>Ask</span></button>
          <button className={activeNav === "documents" ? "active" : ""} onClick={() => setActiveNav("documents") }><Icon name="folder"/><span>Library</span></button>
        </nav>
        <button className="rail-logout" onClick={() => run("Signing out", async () => { await api("/auth/logout", { method: "POST" }); setDocs(null); setTurns([]); setSelected([]); })}><Icon name="logout"/><span>Sign out</span></button>
      </aside>

      <aside className={`library-panel ${showLibrary ? "library-open" : ""}`}>
        <button className="library-close" type="button" onClick={() => setShowLibrary(false)} aria-label="Close library">×</button>
        <div className="panel-top"><div><p>PRIVATE LIBRARY</p><h2>Documents</h2></div><span className="document-count">{docs.length}</span></div>
        <label className={`drop-zone ${dragging ? "dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" onChange={(event) => upload(event.target.files?.[0])} />
          <div className="upload-circle"><Icon name="upload"/></div><b>Add a document</b><span>Drop PDF here · 15 MB max</span>
        </label>
        {uploadWarning && <div className="upload-warning"><b>Instruction-like text detected</b><p>{uploadWarning}</p></div>}

        <div className="scope-header">
          <span>SEARCH SCOPE</span>
          {selected.length > 0 && <button onClick={() => setSelected([])}>Clear</button>}
        </div>
        <div className="document-list">
          {docs.map((doc) => (
            <div className={`document-row ${selected.includes(doc.id) ? "selected" : ""}`} key={doc.id}>
              <button className="document-select" onClick={() => setSelected((current) => current.includes(doc.id) ? current.filter((id) => id !== doc.id) : [...current, doc.id])}>
                <span className="document-icon"><Icon name="file" size={17}/></span>
                <span className="document-meta"><b title={doc.name}>{doc.name}</b><small>{new Date(doc.uploaded_at).toLocaleDateString(undefined, { month:"short", day:"numeric" })}</small></span>
                <span className="select-check">{selected.includes(doc.id) && <Icon name="check" size={13}/>}</span>
              </button>
              <button className="delete-document" title="Delete document" onClick={() => { if (confirm(`Permanently delete ${doc.name}?`)) run("Deleting", async () => { await api(`/documents/${doc.id}`, { method:"DELETE" }); setSelected((current) => current.filter((id) => id !== doc.id)); setTurns([]); await load(); }); }}><Icon name="trash" size={15}/></button>
            </div>
          ))}
          {!docs.length && <div className="empty-library"><Icon name="folder"/><span>Your library is empty</span></div>}
        </div>
      </aside>

      <section className="conversation-panel">
        <header className="conversation-header">
          <div className="conversation-title">
            <button className="mobile-library-button" type="button" onClick={() => setShowLibrary(true)}>
              <Icon name="grid" size={17}/>
              <span>Library</span>
            </button>
            <div>
              <p>{selected.length ? `${selected.length} DOCUMENT${selected.length === 1 ? "" : "S"} IN SCOPE` : "ALL PRIVATE DOCUMENTS"}</p>
              <h1>Research workspace</h1>
            </div>
          </div>
          <div className="workspace-metrics">
            <span><b>{verifiedAnswers}</b> answers</span>
            <span><b>{verifiedClaims}</b> citations</span>
            <div className="secure-badge"><span></span><Icon name="lock" size={13}/> Private session</div>
          </div>
        </header>

        <div className="conversation-scroll">
          {!turns.length ? (
            <div className="empty-conversation">
              <div className="empty-orb"><Icon name="file" size={30}/></div>
              <p>What would you like to verify?</p>
              <span>Ask about contracts, policies, resumes, reports, or manuals.</span>
              <div className="suggestions">
                {["Summarize the key decisions", "What are the skills listed?", "What is the GitHub URL?", "How many years of experience?", "What is the current role?"] .map((prompt) => <button key={prompt} onClick={() => { const input = document.querySelector<HTMLInputElement>("input[name='q']"); if (input) { input.value = prompt; input.focus(); } }}>{prompt}<Icon name="arrow" size={15}/></button>)}
              </div>
            </div>
          ) : <div className="turns">{turns.map((turn, turnIndex) => (
            <article className="turn" key={turnIndex}>
              <div className="question-row"><div className="avatar">YOU</div><h2>{turn.q}</h2></div>
              {!turn.found ? (
                <div className="refusal">
                  <div className="refusal-mark">!</div>
                  <div><b>{turn.partial ? "Only partial evidence found" : "Answer withheld"}</b><p>{turn.reason ?? "The available evidence is insufficient or could not be verified."}</p></div>
                </div>
              ) : (
                <div className="answer">
                  <div className="answer-label"><Icon name="check" size={15}/> Verified answer</div>
                  <p className="direct-answer">{turn.answer}</p>
                  <div className="claims">
                    {(turn.evidence ?? []).map((evidence, evidenceIndex) => {
                      const key = `${turnIndex}-${evidenceIndex}`;
                      return <section id={`source-${key}`} className="source-card" key={key}>
                        <blockquote><span>EXACT SOURCE</span><p>{evidence.quote}</p></blockquote>
                        <div className="source-footer">
                          <button onClick={() => document.getElementById(`source-${key}`)?.scrollIntoView({ behavior:"smooth", block:"center" })}><Icon name="file" size={14}/>{evidence.file}<i>·</i>p. {evidence.page}</button>
                          <button onClick={() => copySource(evidence, key)}><Icon name="copy" size={14}/>{copied === key ? "Copied" : "Copy evidence"}</button>
                        </div>
                      </section>;
                    })}
                  </div>
                  <div className="trust-panel" aria-label="Answer trust details">
                    <div><span>{turn.searched ?? 0}</span><small>passages searched</small></div>
                    <div><span>{turn.verified ?? 0}</span><small>quotes verified</small></div>
                    <div><span>Exact</span><small>evidence mode</small></div>
                  </div>
                </div>
              )}
            </article>
          ))}</div>}
        </div>

        <form onSubmit={ask} className="composer"><div className="composer-inner"><input name="q" required maxLength={1000} placeholder="Ask a question about your documents…"/><button disabled={!!busy || !docs.length} aria-label="Send question"><Icon name="arrow" size={18}/></button></div><div className="composer-meta"><span>{busy ? busy : `${selected.length ? `${selected.length} selected` : "All documents"} · Evidence required`}</span><span>{error || ""}</span></div></form>
      </section>
    </main>
  );
}
