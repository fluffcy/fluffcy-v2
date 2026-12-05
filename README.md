# Fluffcy v2

The new Fluffcy marketplace (pet care in Cyprus). See [PLAN.md](PLAN.md) for the full plan and milestones.

## Run locally

```bash
cp .env.example .env.local   # then fill in values
npm install
npm run dev                  # http://localhost:3000
```

## Where things live

- `src/app/[lang]/…` — pages (English at `/`, other languages at `/el`, `/ru` once added)
- `src/i18n/dictionaries/en.json` — all UI text (copy to `el.json` / `ru.json` to translate)
- `src/content/en/*.md` — About, Terms, Privacy texts
- `render.yaml` — Render hosting config

Secrets go in `.env.local` (gitignored) and in Render's Environment settings — never in git.
