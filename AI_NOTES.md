# AI Notes

## Prompt log

- 2026-12-11: "C:\Users\SNEHAL\Downloads\ViralLens_Take-Home__Chat_With_Your_Documents.pdf this is te assignment help me with creating it"

## Real mistakes made by AI

- Mistake: Used workspace-style backslashes and the wrong nested path in the first file-read and Git commands. Caught by file-not-found/Git-not-a-repository errors. Fix: listed the actual folders and reused the confirmed project path `c:\Users\SNEHAL\Downloads\docchat\docchat`.
- Mistake: None of the remaining assignment steps can be performed or truthfully reported until the local Docker runtime is available. Caught by `docker` not being recognized and WSL not being installed.
- Docker verification: no `docker` command, Docker Desktop process, or standard Docker executable was found after the user reported installation. Caught via `docker version`, process/executable checks, and PATH inspection. No Docker result is claimed until `docker compose up --build` completes successfully.
- 2026-12-11 Docker update: Docker Desktop files and the Docker CLI were extracted successfully, but the elevated installer reports another instance already running and the Docker engine is unavailable (`docker_engine` named pipe missing). No Docker Compose success is claimed.
- 2026-12-11 Test mistake: exporting `SYSTEM` initially replaced the full safety prompt with only “Answer only from the sources.” Caught by the prompt-injection test; restored the untrusted-source and JSON-only instructions.
- 2026-12-11 PDF fixture mistake: the one-line ReportLab generation command had mismatched list comprehension brackets and created no PDFs. Caught by `SyntaxError`; replaced it with a simple Python script.
- 2026-12-11 PDF extraction result: local `pypdf` read the 40-page fixture as 40 pages (2342 extracted characters) and the table-heavy fixture as 3 pages (3027 characters, table headers found). RAG wrong-answer/refusal results are not claimed because Docker/Postgres/LLM integration was unavailable.
- 2026-12-11 Chunking mistake: the original overlap logic retained four lines after splitting, allowing chunks to grow to about 3000 characters instead of the 1500-character limit. Caught by the bounded-chunk test; replaced with strict size-bounded chunk assembly.
- 2026-12-11 Dependency result: Next 16.5.1 upgrade passed frontend typecheck and production build; `npm audit --omit=dev` reports zero vulnerabilities for the frontend. Next added `.next/dev/types/**/*.ts` and set `jsx` to `react-jsx` in `tsconfig.json` during the build.
- 2026-12-11 Recruiter implementation: added selected-document retrieval, evidence cards, copyable source passages, refusal reasons, Caddy HTTPS configuration, production environment defaults, and README verification sections.
- 2026-12-11 Verification: 12 server tests pass, both strict TypeScript checks pass, and Next.js production build passes. Live Docker Compose and provider answers remain unverified because the Docker engine/named pipe was unavailable.
- 2026-12-11 Deployment mistake: Railway monorepo builds failed because service Dockerfiles copied `package.json` from the repository root. Docker context and Dockerfiles were corrected to copy `server/...` and `web/...`, and Docker Compose now uses the root context.
- 2026-12-11 Live Railway result: web returned HTTP 200 at https://web-production-7ed31203.up.railway.app, server health returned {"ok":true}, and live signup returned {"ok":true} through Next.js proxy → Express → PostgreSQL.
- 2026-12-11 Product upgrade: added a provider-free 384-dimensional local embedding and extractive quote-backed chat fallback. It remains functional without an API key, while provider-backed embeddings/chat activate automatically when LLM_API_KEY is configured.
- 2026-12-11 UI upgrade: replaced the generic starter interface with a branded Lexora workspace, drag-and-drop PDF upload, document scope controls, evidence cards, responsive mobile navigation, and a refined editorial visual system.
- 2026-12-11 Test mistake: one fallback test passed an array/object pair to chat instead of JSON, causing a `[object Object]` parse failure. Caught by the Vitest suite and removed; the valid JSON fallback test passes.
- 2026-12-11 Live RAG verification: signup and table-heavy PDF upload returned ok=true. The live keyless ask for `What is the role of User 3?` returned HTTP 200 and the exact quote `User 3    Admin    South    Approved`, page 1.
- 2026-12-11 SQL fixes: keyless retrieval used $3 for document IDs instead of an unbound $3; provider retrieval retained $4. Exact identifier matching also prevents User 3 from matching User 30/31.
- 2026-12-12 Live verification: the assignment PDF summary now prioritizes wrong-answer safety and privacy passages. The resume-only live query for a 4-year full-stack resume returned exact TypeScript/React/Next.js/Node.js/Express/PostgreSQL evidence plus role, portfolio, and study recommendations.
- 2026-12-12 Recruiter UX update: added detailed resume career guidance for target roles, quantified impact, RAG portfolio work, study priorities, application sectors, and STAR interview preparation. Added mobile library drawer, workspace metrics, larger responsive prompt grid, and accurate file/grid/lock/check icons.
- 2026-12-12 Fix: generic resume matching could answer GitHub/contact questions with unrelated text. Added contact and direct-fact extraction priority for GitHub, email, phone, experience, role, company, skills, projects, certifications, education, and location.
- 2026-12-12 User feedback: Generic fallback could return unrelated resume text. Added contact/direct-fact priority for GitHub, email, phone, experience, role, company, skills, projects, certifications, education, and location, while reserving career guidance for career questions.
