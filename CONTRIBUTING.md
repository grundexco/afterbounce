# Contributing to Afterbounce

Thanks for taking a look. Bug reports, fixes and small improvements are welcome. For a larger change, open an issue first so we can agree on the approach before you put time into it.

By taking part, you agree to follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Set up

You need Node 24, npm, and FFmpeg with ffprobe on your `PATH`.

```sh
npm ci
npm test
npm run dev
```

The app opens at http://127.0.0.1:3250 in local mode (SQLite and local audio files, no accounts). To work on hosted features, connect your own Supabase project as described in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). Never point a development copy at the production project.

## Make a change

1. Fork the repository and create a branch from `main`.
2. Keep the change focused. Commit each substantial step separately with a message that says what changed, for example "Keep the playhead when switching mixes".
3. Add or update tests in `tests/` for behavior you change.
4. Run `npm test` and `npm run build` before you push.
5. Open a pull request against `main` and fill in the template. GitHub Actions runs the unit tests, a production build, the database migration and permission checks, and browser checks. All of them must pass before merging.

## Database changes

Add a new file to `supabase/migrations/` named with the next timestamp. Don't edit a migration that has already been applied. Keep row-level security on every table, and update the database tests in `tests/*.sql` for any new policy or function.

## What not to commit

- Credentials or `.env` files. `.env.example` lists the setting names only.
- Music, recordings or project files you don't have the rights to share. Tests generate their own synthetic audio.
- Generated output such as `.next/`, local databases or exported videos.

## Licensing

By contributing, you agree that your code is released under the [MIT License](LICENSE). Audio and artwork follow the separate terms described in the README.
