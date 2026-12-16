# Security policy

## Supported versions

Only the current `main` branch, which is what runs at https://afterbounce.vercel.app, receives security fixes.

## Reporting a vulnerability

Please don't open a public issue for a security problem.

Report it privately through GitHub instead: open the repository's **Security** tab and choose **Report a vulnerability**, or go straight to https://github.com/grundexco/afterbounce/security/advisories/new. Only the maintainer can see the report.

Helpful details include:

- what an attacker could do, and which page or API route is involved
- steps to reproduce, with synthetic accounts and audio
- the browser and commit you tested

Afterbounce is maintained by one person, so reports are handled on a best-effort basis.

## Testing guidelines

- Use accounts you created yourself. Don't access, change or delete another producer's tracks, notes or links.
- Don't upload real music you don't own, and don't run automated scans or load tests against the production site.
- To test hosted behavior in depth, run your own copy against a separate Supabase project. See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Scope

In scope: this repository's code, its database migrations and policies, and the deployment at afterbounce.vercel.app.

Out of scope: vulnerabilities in Supabase, Vercel or other third-party services themselves. Please report those to the provider.
