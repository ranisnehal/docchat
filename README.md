# DocChat: chat with your documents

## Run
Copy `.env.example` to `.env`, fill it in, run `docker compose up --build`, open http://localhost:3000

## How it works
Next.js proxies `/api` to Express. PDFs are converted to text (`pdftotext -layout`), chunked by page and embedded into Postgres + pgvector.
A question runs vector and keyword search over the user's own chunks. The model returns claims with quotes; the server checks each quote against its source.

## Decisions and trade-offs
- Refuse rather than guess: one bad quote rejects the answer. Some correct answers will be refused.
- One database for users, text and vectors: delete is a single cascade.
- Exact vector search, no index: full recall, slower at large scale.
- Original files and chats are not stored: less to leak, but no file preview or history.
- Same filename means new version.

## Not built, and why
OCR, other file types, follow-up questions, streaming (answers are verified first), password reset. All left out to keep the core reliable within 48 hours.

## Biggest risks
- A real quote can still be misread or taken out of context.
- Complex tables (merged cells, multi-page) can lose structure.
- Prompt injection is reduced, not eliminated.
- Document text is sent to the AI provider; backups and provider retention can outlive a delete.
- A renamed new version leaves the old one searchable.

## AI setup
See `CLAUDE.md`. Built with Claude. Main prompts: TODO

## Where the AI was wrong
TODO
