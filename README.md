# DocChat

Evidence-first RAG for private PDF collections.

## What it does

- Account signup and login with private document workspaces
- PDF upload, layout-preserving text extraction, page-aware chunking, and pgvector embeddings
- Hybrid vector and PostgreSQL keyword retrieval
- Optional selected-document filtering
- Exact quote verification: unverifiable claims reject the whole answer
- Clickable evidence cards with filename, page number, and copyable source passage
- Atomic same-filename re-upload replacement
- Cascade delete that removes document metadata and chunks
- No original PDF or chat-history storage

## Stack

- Next.js 16 and React 19 with Tailwind CSS 4
- Express 5
- PostgreSQL 16 plus pgvector
- OpenAI-compatible chat and embedding API
- Docker Compose and Caddy HTTPS reverse proxy

## Run locally

```bash
cp .env.example .env
# Set JWT_SECRET and provider values in .env

docker compose up --build
```

Open `http://localhost:3000` for direct local access. The Compose stack also includes Caddy on port 80/443; set `DOMAIN` to a public DNS name for automatic HTTPS.

## Environment variables

| Variable | Purpose |
|---|---|
| `JWT_SECRET` | Signs 24-hour HttpOnly login cookies |
| `LLM_BASE_URL` | OpenAI-compatible provider base URL |
| `LLM_API_KEY` | Provider API key |
| `CHAT_MODEL` | Chat completion model |
| `EMBED_MODEL` | Embedding model |
| `DOMAIN` | Public domain used by Caddy |

The repository contains only `.env.example`; never commit `.env` or provider keys.

## Security

- Document and chunk queries require `user_id`.
- Selected-document queries additionally require document membership in the user's workspace.
- Login/signup authentication limits are keyed by IP rather than email, preventing one shared limit across many email addresses.
- Uploads enforce PDF MIME type, PDF magic header, 15 MB limit, normalized filenames, control-character removal, and text extraction.
- Cookies are HttpOnly and SameSite=Strict; production cookies are Secure.
- Uploaded text is explicitly untrusted and cannot override system instructions.
- Server/provider failures return generic errors.

## RAG design

PDF text is extracted with `pdftotext -layout`, split by page and into bounded chunks, then embedded. Questions use vector retrieval plus PostgreSQL full-text ranking. The model must return exact copied quotes. The server independently verifies every quote against its source passage and rejects the answer if any quote is missing or fabricated.

The app refuses instead of guessing. Complex tables and PDF layout still carry extraction risk.

## Replacement and deletion

The `(user_id, name)` key is unique. Re-upload downloads no original file; embeddings are generated before the old row is deleted. Replacement then runs in one transaction and cascades only after the new chunks are inserted. Delete removes the document row and all child chunks through `ON DELETE CASCADE`.

## Not built

- OCR for scanned PDFs
- Streaming answers
- Chat history
- Password reset/email verification
- Automatic detection of renamed versions

These are omitted to keep the MVP reliable within the 48-hour assignment scope.

## Verified locally

- 12 Vitest server tests pass.
- Server and frontend strict TypeScript checks pass.
- Next.js 16 production build passes.
- Frontend and server production dependency audits report zero vulnerabilities.
- 40-page fixture: 40 pages, 2342 extracted characters.
- Table-heavy fixture: 3 pages, 3027 extracted characters, table headers detected.

## Environment limitations

This machine did not provide a running Docker engine, so live Compose startup and live Postgres/provider answer tests were not claimed. The Dockerfiles and Compose stack are included for one-command startup.

## HTTPS deployment

Caddy is configured to reverse-proxy the Next.js application and automatically request certificates for `DOMAIN`. Point the domain's DNS A/AAAA records to the host, open ports 80/443, set the `.env` secrets, and run `docker compose up --build -d`.

## AI setup

See `CLAUDE.md` and `AI_NOTES.md`. The notes contain prompt history and real mistakes caught through tests or runtime checks.

## Live demo

- App: https://web-production-7ed31203.up.railway.app
- API health: https://server-production-842785a3.up.railway.app/health

Verified live: web returned HTTP 200, server returned `{"ok":true}` for `/health`, live signup completed, a table-heavy PDF uploaded successfully, and asking for `User 3` returned the exact source row `User 3    Admin    South    Approved` with page 1 evidence.

## Demo account

- Email: `demo@lexora.app`
- Password: `LexoraDemo123!`

The login page includes a **Use demo** action that fills these credentials. New users can still select **Create a private workspace** to create their own account.

## API-key-free mode

When `LLM_API_KEY` is absent, DocChat uses deterministic local embeddings and extractive sentence matching instead of disabling the app. Answers remain scoped and every emitted quote is verified against source text. Setting `LLM_API_KEY` upgrades chat and embeddings to the configured OpenAI-compatible provider automatically.

## Document and resume intelligence

- Summary prompts return ranked, deduplicated source passages with page and filename evidence.
- Resume and career questions identify skills present in the PDF, then return role targets, portfolio guidance, study priorities, and interview preparation grounded in resume text.
- Table and identifier questions prefer exact rows before broader passages.

## Career and resume guidance

Career questions are scoped to the selected resume and return evidence-linked claims covering target roles, strongest skills, quantified achievements, RAG portfolio work, study priorities, application sectors, and interview stories. These recommendations are grounded in resume passages and never presented as facts outside that evidence.

## Exact document answers

The keyless fallback prioritizes exact resume facts before generic ranking. GitHub, email, phone, experience, current role, company, skills, projects, certifications, education, and location questions are matched to source lines with direct evidence. Career questions receive longer resume-grounded guidance only when the question is explicitly about jobs or study.
