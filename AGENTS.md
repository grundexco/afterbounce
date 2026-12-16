<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Working in this repository

- Commit each substantial feature or change separately, with a descriptive message, after checking the affected workflow. Preserve this history; don't squash or rewrite published commits.
- Work on a branch. Push it, wait for the GitHub Actions checks to pass, then merge into `main`.
- `main` deploys to production through the Git-connected Vercel project. After a merge, check the changed workflow on https://afterbounce.vercel.app.
- Keep original project files (such as FL Studio sessions), complete masters, other private music and credentials out of the repository.
