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

export type ChatEvidence = { quote: string; source: number };
export type ChatAnswer = { answer: string; evidence: ChatEvidence[]; partial?: boolean; reason?: string };

export async function chat(system: string, user: string): Promise<string> {
  if (!process.env.LLM_API_KEY) {
    let payload: { question: string; sources: { source: number; file: string; page: number; text: string }[] };
    try {
      payload = typeof user === "string" ? JSON.parse(user) : { question: "", sources: [] };
    } catch {
      payload = { question: "", sources: [] };
    }

    const question = payload.question.trim();
    const normalizedQuestion = question.toLowerCase();
    const terms = question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

    if (/\b(improve|advice|suggest|study|how should|how can i|where should i|what should i|best way|opinion)\b/i.test(normalizedQuestion)) {
      return JSON.stringify({ answer: "", evidence: [], reason: "Advice and opinion questions are not answered by this document-only mode." } satisfies ChatAnswer);
    }

    const wantsGitHub = /github|git hub|repository/i.test(normalizedQuestion);
    const wantsEmail = /email|mail address|e-mail/i.test(normalizedQuestion);
    const wantsPhone = /phone|mobile|contact number|telephone/i.test(normalizedQuestion);

    const contact: ChatAnswer | null = (() => {
      for (const source of payload.sources) {
        const lines = source.text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
        if (wantsGitHub) {
          for (const line of lines) {
            const match = line.match(/(?:https?:\/\/)?github\.com\/[A-Za-z0-9_.-]+/i);
            if (match) {
              const url = match[0].startsWith("http") ? match[0] : `https://${match[0]}`;
              const fullLine = line.includes(url) || line.includes(match[0]);
              return {
                answer: `The GitHub URL is ${url}.`,
                evidence: [{ quote: fullLine ? line : `Link: GitHub -> ${url}`, source: source.source }],
                partial: !fullLine,
              };
            }
          }
        }
        if (wantsEmail) {
          for (const line of lines) {
            const match = line.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
            if (match) return { answer: `The email address is ${match[0]}.`, evidence: [{ quote: line, source: source.source }] };
          }
        }
        if (wantsPhone) {
          for (const line of lines) {
            const match = line.match(/(?:\+\d{1,3}[-\s]?)?(?:\d[-\s]?){8,12}\d/);
            if (match) return { answer: `The phone number is ${match[0].trim()}.`, evidence: [{ quote: line, source: source.source }] };
          }
        }
      }
      return null;
    })();

    if (contact) return JSON.stringify(contact satisfies ChatAnswer);

    const experience = /experience|years|how long/i.test(normalizedQuestion);
    const role = /current role|job title|position|designation|what do you do/i.test(normalizedQuestion);
    const company = /company|employer|where do you work/i.test(normalizedQuestion);
    const skills = /skills|technologies|tech stack|tools/i.test(normalizedQuestion);
    const project = /project|projects|portfolio/i.test(normalizedQuestion);
    const certification = /certificate|certification|certifications|cloud/i.test(normalizedQuestion);

    const directPatterns: RegExp | null = experience ? /\d+\+?\s*years?|experience/i
      : role ? /consultant|developer|engineer|role/i
      : company ? /EY|Accenture|Deloitte|consultant|developer/i
      : skills ? /React|Node\.js|REST|TypeScript|JavaScript|PostgreSQL|MySQL|Docker|AWS|RAG/i
      : project ? /project|Ghar Ka Khana|chatbot|RAG/i
      : certification ? /certificate|certification|Google Cloud|Microsoft Azure|AI-900|Generative AI/i
      : null;

    if (directPatterns) {
      for (const source of payload.sources) {
        const line = source.text.split(/\n+/).map((item) => item.replace(/\s+/g, " ").trim()).find((item) => item.length >= 12 && directPatterns.test(item));
        if (line) {
          const answer = experience ? `The resume states: ${line}`
            : role ? `The current role appears to be described by: ${line}`
            : company ? `The resume mentions this employer/context: ${line}`
            : skills ? `The resume lists these skills in context: ${line}`
            : project ? `The resume describes this project context: ${line}`
            : `The resume lists this certification/context: ${line}`;
          return JSON.stringify({ answer, evidence: [{ quote: line, source: source.source }] } satisfies ChatAnswer);
        }
      }
    }

    const summary = /summarize|summary|overview|key decisions|key points|highlights/i.test(normalizedQuestion);
    if (summary) {
      const evidence = payload.sources.flatMap((source) =>
        source.text.split(/[.!?\n]+/).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => line.length >= 25).slice(0, 2).map((line) => ({ quote: line, source: source.source }))
      ).filter((item, index, all) => all.findIndex((other) => other.quote === item.quote) === index).slice(0, 3);
      if (evidence.length) {
        const answer = `The document summary is: ${evidence.map((item) => item.quote).join(" ")}`;
        return JSON.stringify({ answer, evidence } satisfies ChatAnswer);
      }
    }

    for (const source of payload.sources) {
      const sentences = source.text.split(/[.!?\n]+/).map((sentence) => sentence.replace(/\s+/g, " ").trim()).filter((sentence) => sentence.length >= 20);
      const scored = sentences.map((sentence) => {
        const lower = sentence.toLowerCase();
        const score = terms.reduce((sum, term) => sum + (lower.includes(term) ? 1 : 0), 0);
        return { sentence, score };
      }).sort((a, b) => b.score - a.score);
      if (scored[0]?.score > 0) {
        const answer = `According to the document, ${scored[0].sentence}`;
        return JSON.stringify({ answer, evidence: [{ quote: scored[0].sentence, source: source.source }] } satisfies ChatAnswer);
      }
    }

    return JSON.stringify({ answer: "", evidence: [], reason: "No relevant source passage clearly answered the question." } satisfies ChatAnswer);
  }

  const r = await call("/chat/completions", {
    model: process.env.CHAT_MODEL,
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  return r.choices[0].message.content;
}
