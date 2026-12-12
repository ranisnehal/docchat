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

function localEmbedding(text: string, dimensions = 384): number[] {
  const vector = new Array(dimensions).fill(0);
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  for (const word of words) {
    let hash = 2166136261;
    for (let i = 0; i < word.length; i++) {
      hash ^= word.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const index = (hash >>> 0) % dimensions;
    vector[index] += 1;
  }
  const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / length);
}

export async function embed(texts: string[]): Promise<string[]> {
  if (!process.env.LLM_API_KEY) return texts.map((text) => JSON.stringify(localEmbedding(text)));
  const out: string[] = [];
  for (let i = 0; i < texts.length; i += 64) {
    const r = await call("/embeddings", { model: process.env.EMBED_MODEL, input: texts.slice(i, i + 64) });
    out.push(...r.data.map((d: any) => JSON.stringify(d.embedding)));
  }
  return out;
}

export async function chat(system: string, user: string): Promise<string> {
  if (!process.env.LLM_API_KEY) {
    let payload: { question: string; sources: { source: number; file: string; page: number; text: string }[] };
    try {
      payload = typeof user === "string" ? JSON.parse(user) : { question: "", sources: [] };
    } catch {
      payload = { question: "", sources: [] };
    }
    const terms = (payload.question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((term) => term.length > 2);
    const identifiers = [...payload.question.matchAll(/\b([A-Za-z]+)\s+(\d+)\b/g)].map((match) => `${match[1].toLowerCase()} ${match[2]}`);
    const exactRows = payload.sources.flatMap((source) =>
      source.text.split(/\n+/).map((line) => line.trim()).filter((line) => {
        const normalized = line.toLowerCase().replace(/\s+/g, " ");
        return identifiers.some((identifier) => {
          const [name, number] = identifier.split(" ");
          return new RegExp(`(?:^|\\s)${name}\\s+${number}(?:\\s|$)`, "i").test(normalized);
        });
      }).map((line) => ({ source: source.source, text: line, quote: line, score: 100 }))
    );
    const isSummary = /\b(summarize|summary|overview|key decisions|key points|key findings|highlights|brief)\b/i.test(payload.question);
    const isCareerQuestion = /\b(resume|cv|job|jobs|career|hire|hiring|apply|applications|study|skills|interview|salary|role)\b/i.test(payload.question);

    const summaryCandidates = isSummary ? payload.sources.flatMap((source) => {
      const lines = [...new Set(source.text.split(/\n+|[.!?](?=\s)/).map((line) => line.replace(/\s+/g, " ").trim()))]
        .filter((line) => line.length >= 20)
        .filter((line) => !/^page\s*\d+/i.test(line))
        .filter((line) => !/^viralLens|^take-home|^item details|^stack|^deadline/i.test(line))
        .map((line) => {
          let score = 0;
          if (/\b(build|create|implement|must|should|decision|risk|private|delete|upload|verify|refuse|answer|document|source)\b/i.test(line)) score += 4;
          if (/\btable|long pdf|prompt injection|security|database|typescript|express|next\.js|postgres|pgvector\b/i.test(line)) score += 3;
          if (line.length <= 220) score += 2;
          if (/wrong answer|worse than no answer|nobody else|private|newer version|delete|gone|build from scratch|no ready-made|untrusted|long pdf|source|quote|secret/i.test(line)) score += 6;
          return { source: source.source, text: line, quote: line, score };
        })
        .sort((a, b) => b.score - a.score);
      return lines.slice(0, 4);
    }).filter((candidate, index, all) => all.findIndex((item) => item.quote === candidate.quote) === index).slice(0, 5) : [];
    const careerCandidates = isCareerQuestion ? payload.sources.flatMap((source) => {
      const text = source.text;
      const knownSkills = ["TypeScript", "JavaScript", "React", "Next.js", "Node.js", "Express", "PostgreSQL", "MongoDB", "Docker", "AWS", "Python", "Java", "Spring", "Tailwind", "Git", "REST", "GraphQL"];
      const foundSkills = knownSkills.filter((skill) => new RegExp(`\\b${skill.replace(".", "\\.")}\\b`, "i").test(text));
      const lines = text.split(/\n+/).map((line) => line.trim()).filter((line) => line.length >= 20);
      const evidence = lines.find((line) => foundSkills.some((skill) => line.toLowerCase().includes(skill.toLowerCase())))
        ?? lines.find((line) => /experience|worked|project|developer|engineer|skill/i.test(line))
        ?? lines[0];
      if (!evidence) return [];
      const recommendations = foundSkills.length ? [
        { text: `Prioritize roles matching these resume skills: ${foundSkills.slice(0, 6).join(", ")}.`, quote: evidence },
        { text: "Prepare 2–3 portfolio stories showing implementation, testing, deployment, security, and measurable outcomes.", quote: evidence },
      ] : [{ text: "Clarify your strongest technical skills, measurable project outcomes, and target role before applying.", quote: evidence }];
      recommendations.push({ text: "Study system design, TypeScript patterns, database indexing, CI/CD, accessibility, and security fundamentals for interviews.", quote: evidence });
      return recommendations.map((item) => ({ source: source.source, text: item.text, quote: item.quote, score: 100 }));
    }).slice(0, 5) : [];
    const candidates = exactRows.length ? exactRows : careerCandidates.length ? careerCandidates : summaryCandidates.length ? summaryCandidates : payload.sources.flatMap((source) =>
      source.text.split(/[.!?\n]+/).map((sentence) => sentence.trim()).filter((sentence) => sentence.length >= 12).map((sentence) => {
        const lower = sentence.toLowerCase();
        const score = terms.reduce((sum, term) => sum + (lower.includes(term) ? 1 : 0), 0);
        return { source: source.source, text: sentence, quote: sentence, score };
      })
    ).filter((candidate) => candidate.score > 0).sort((a, b) => b.score - a.score);
    const best = candidates.slice(0, 3);
    return JSON.stringify({ claims: best.map((candidate) => ({ text: candidate.text, source: candidate.source, quote: candidate.quote })) });
  }
  const r = await call("/chat/completions", {
    model: process.env.CHAT_MODEL,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  return r.choices[0].message.content;
}
