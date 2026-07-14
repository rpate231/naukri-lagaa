# Naukri Lagaa

AI-powered job-search copilot: build a profile from your documents, answer a 15-question
AI interview to define your search criteria, then discover, score, track, and tailor
resumes for real job postings — all running locally on your machine.

**Status: in progress.** Planning is done (see [PRD.md](./PRD.md)). Scaffold, data core, and
Page 1 (profile intake — upload, AI synthesis, review/edit gate) are built and verified
end-to-end. Later pages are in progress.

## Stack

TypeScript end-to-end in an Nx monorepo: Angular (standalone + Signals) frontend,
NestJS API, Prisma over SQLite (Postgres-portable), Zod-validated boundaries, pluggable
AI provider (Ollama by default — local and free; Groq/OpenRouter opt-in), Jest + Playwright.

## First-time setup

Requires Node 20+. Optional: [Ollama](https://ollama.com) running locally for the default
$0 AI provider (`ollama pull llama3.1:8b`).

```sh
bash bootstrap.sh
```

This installs Nx, generates the `web` (Angular) and `api` (NestJS) apps and the `shared`
lib via the official generators, creates `.env` from `.env.example`, runs the initial
Prisma migration, and verifies build + lint + test.

## Run

```sh
npm run api     # NestJS on http://localhost:3000/api
npm start       # Angular on http://localhost:4200 (proxies /api to 3000)
```

## Layout

```
apps/web        Angular app (pages: profile intake, criteria interview, tracker)
apps/api        NestJS API (profile synthesis, interview, discovery, tailoring)
libs/shared     Zod schemas / shared contracts
prisma/         schema.prisma + migrations (SQLite dev.db, gitignored)
workspace/      YOUR artifacts — profile.md, criteria.md, tailored PDFs (gitignored)
```

## Data sources & terms of service

Job discovery uses official, public ATS APIs (Greenhouse, Lever, Ashby, Workday) — these
are published by the ATS vendors for exactly this kind of consumption. An optional
LinkedIn guest-endpoint source exists behind `LINKEDIN_GUEST_ENABLED` and is **off by
default**: automated access is against LinkedIn's Terms of Service — enabling it is your
call and your responsibility.

Your documents, profile, database, and generated resumes never leave your machine unless
you opt into a hosted AI provider.
