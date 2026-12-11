async function call(path: string, body: object): Promise<any> {
  const r = await fetch(`${process.env.LLM_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.LLM_API_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`LLM request failed: ${r.status}`);
  return r.json();
}
export async function embed(texts: string[]): Promise<string[]> {
  const out: string[] = [];
  for (let i = 0; i < texts.length; i += 64) {
    const r = await call("/embeddings", { model: process.env.EMBED_MODEL, input: texts.slice(i, i + 64) });
    out.push(...r.data.map((d: any) => JSON.stringify(d.embedding)));
  }
  return out;
}
export async function chat(system: string, user: string): Promise<string> {
  const r = await call("/chat/completions", {
    model: process.env.CHAT_MODEL,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  return r.choices[0].message.content;
}
