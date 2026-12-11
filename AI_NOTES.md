# AI Notes

## Prompt log

- 2026-12-11: "C:\Users\SNEHAL\Downloads\ViralLens_Take-Home__Chat_With_Your_Documents.pdf this is te assignment help me with creating it"

## Real mistakes made by AI

- Mistake: Used workspace-style backslashes and the wrong nested path in the first file-read and Git commands. Caught by file-not-found/Git-not-a-repository errors. Fix: listed the actual folders and reused the confirmed project path `c:\Users\SNEHAL\Downloads\docchat\docchat`.
- Mistake: None of the remaining assignment steps can be performed or truthfully reported until the local Docker runtime is available. Caught by `docker` not being recognized and WSL not being installed.
- Docker verification: no `docker` command, Docker Desktop process, or standard Docker executable was found after the user reported installation. Caught via `docker version`, process/executable checks, and PATH inspection. No Docker result is claimed until `docker compose up --build` completes successfully.
- 2026-12-11 Docker update: Docker Desktop files and the Docker CLI were extracted successfully, but the elevated installer reports another instance already running and the Docker engine is unavailable (`docker_engine` named pipe missing). No Docker Compose success is claimed.
- 2026-12-11 Test mistake: exporting `SYSTEM` initially replaced the full safety prompt with only “Answer only from the sources.” Caught by the prompt-injection test; restored the untrusted-source and JSON-only instructions.
