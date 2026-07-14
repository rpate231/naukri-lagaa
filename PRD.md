# PRD — Naukri Lagaa (working name, workshop before repo goes public)

**Status:** Draft v1.2 — tech config locked 2026-07-13 · pending: Page 3 deep-dive, Interview Prep tool spec, settings workshop, final sign-off
**Owner:** Rithvik Reddy Patel
**Predecessors:** `job-applications-done` (Phase 1, Notion + Claude/MCP — live) · `job-search-command-center` repo (parked Angular+Node+SQLite design)

---

## 1. Problem & why now

Job searching costs hours daily: finding real postings, filtering out non-fits (no sponsorship, wrong title, low comp), tailoring a resume per application, and tracking everything. Phase 1 proved the pipeline works — ATS-board discovery with hard gates and 0–100 scoring, truthful resume tailoring, a Notion tracker with 25+ real rows — but it's personal (Rithvik's criteria are hardcoded), stitched together with Claude sessions and scripts, and unusable by anyone else.

**Why now, and why this shape:**
1. Phase 2 (a real web app over a real database) was already the plan in `planning.md`. The pipeline logic is proven; it needs a product wrapper.
2. Rithvik needs a **portfolio-grade full-stack project** on GitHub for the QA→SDE pivot. A clone-and-run, tested, documented TypeScript web app with AI integration is exactly the artifact an SDE II interview loop wants to see.
3. Generalizing "Rithvik's criteria" into "AI-generated criteria per user" turns a personal tool into a product any job seeker can use.

## 2. Distribution model (LOCKED)

**Clone-and-run local app.** Users clone the public GitHub repo and run it on their own machine. All user data stays local:
- **SQLite via Prisma** — the DB is a file in the app folder; zero setup beyond `npm install`. Prisma keeps a later Postgres/hosted swap cheap.
- **Artifacts are real files** — `profile.md`, `job-search-criteria.md`, and tailored PDFs land in a visible, gitignored `workspace/` folder. The DB indexes them; the files are the user's.
- Setup: `npm install && npm run start` (docker-compose optional convenience, not a requirement).

## 3. Final tech config (LOCKED 2026-07-13)

**Language & repo:** TypeScript end-to-end · **Nx monorepo** (Angular app + NestJS API in one repo)

**Frontend:** Angular — standalone components + Signals · Angular Material (UI) · ngx-charts (Page 3 dashboard charts)

**Backend:** NestJS on Express — modular, DI, mirrors Angular's structure

**Database & ORM:** Prisma ORM · SQLite for dev/local ($0, in-process, zero setup) · schema kept Postgres-portable for a future SaaS/multi-user move

**AI runtime (pluggable):** one `AIProvider` interface, two adapters —
- `OllamaProvider` — **default**, local, $0, no key
- `HostedProvider` — opt-in free tier (Groq / OpenRouter), key in `.env`, **off by default**
- Selected via config/env var; user never forced to pay. (Quality note: local-model output quality depends on user hardware; the Page 1 review gate is the safety net.)

**Data acquisition (clarified 2026-07-13 — v1 does no browser scraping):**
- *Tier 1 — JSON APIs:* ATS boards (Greenhouse/Lever/Ashby/Workday) via plain HTTP/JSON. The core pipeline. Not scraping.
- *Seed companies & tokens (LOCKED: pure AI generation):* no shipped dataset — the AI proposes companies + board-slug guesses from the user's criteria; the app probes each ATS API live, keeps hits, **caches verified tokens locally** (cold-start cost paid once; seed list self-grows), and lists dead guesses in the run report. 🟡 Risk on file: local-model slug hallucination → low first-run hit rates; fallback (additive, not a redesign) is a curated starter dataset.
- *Tier 2 — HTML endpoints:* LinkedIn guest API (behind flag) + some JD pages return server-rendered HTML → `fetch()` + cheerio parsing. No browser.
- *Tier 3 — browser rendering:* 🟠 **ON HOLD (Rithvik, 2026-07-13).** Not in v1. The `JobSource` interface keeps the slot open for future custom-portal adapters; Playwright remains in the repo only as the e2e test runner. Crawlee only if job-queueing is ever needed.

**Document generation:** Playwright `page.pdf()` — HTML→PDF for tailored resumes and the interview-prep HTML. 🟢 LOCKED 2026-07-13: Playwright-only, no Puppeteer — one headless-browser stack, already present as the e2e runner.

**File parsing (Page 1):** pdf-parse/pdfjs (PDF) · mammoth (DOCX) · plain read (MD/TXT) · no OCR in v1

**Validation & quality:** Zod via `nestjs-zod` — shared types, runtime-safe front↔back boundaries · Jest (unit, both ends) · Playwright (e2e) · ESLint + Prettier

**Deployment posture:** local-first, no auth in v1 · architected clean for multi-user later (auth/hosting not built)

**Other locked product decisions:**

| Decision | Choice |
| :-- | :-- |
| User model | Single-user v1, multi-user-ready schema (`user_id` everywhere) |
| Job sources | ATS official APIs + industry seed companies resolved to ATS backends + pluggable `JobSource` interface; LinkedIn guest API behind off-by-default flag + ToS note |
| Data store | Local SQLite + file `workspace/`; Notion not in the loop |
| PDF resume rules | Port of `render_resume.py`: one page, ≤3 bullets/role, no tables, ATS-clean |
| Name | "Naukri Lagaa" working title; final naming workshop before repo publication |

## 4. Scope

### Page 1 — Starter / Profile intake (LOCKED)
- Inputs: Name + resume (required); CV, certificates, profile history (optional). PDF, DOCX, TXT/MD only (no OCR in v1 — scanned-image files get a clear error + paste-as-text fallback).
- Analyze → LLM synthesizes two artifacts: human-readable `profile.md` (summary, experience, skills, education/certs) and a structured **truthful bullet store** (per-role bullet superset + skills inventory — the generalized `master_resume.yaml` that tailoring draws from).
- **Review + edit gate:** user reviews and can edit the synthesized profile inline; Confirm proceeds to Page 2. Nothing flows downstream unreviewed.
- **Profile updates:** uploading new docs later triggers AI re-synthesis, merging new material into the existing profile corpus. (Downstream criteria-staleness behavior → settings-page workshop, open.)
- Stored server-side (workspace folder) + downloadable.

### Page 2 — Job Criteria interview (LOCKED)
- Adaptive AI questionnaire seeded from `profile.md`; each question builds on answers so far. **Hard stop at 15 total.** Plain-text answers.
- **Progress bar** ("Question 7 of 15"). **Skip allowed** — skipped questions cycle back at the end and must be answered before the interview completes (all 15 answered, always).
- Output `job-search-criteria.md`, three machine-consumable sections (the contract with Page 3):
  1. **Hard filters** — generalized gates: work-authorization needs, comp floor, title include/exclude, location
  2. **Scoring weights** — per-user 0–100 rubric (Phase 1 scoring-spec structure, user-specific weights)
  3. **Search query seeds** — titles, keywords, industry seed companies
- Stored in workspace + downloadable. Criteria editing/regeneration UI deferred (settings workshop).

### Page 3 — Job Tracker, home page (LOCKED except chart #2)
- Charts row: pie of status distribution. **Chart #2: deferred placeholder** — decide later, low priority.
- **Search Jobs:** manual button + **optional opt-in scheduler** (in-app node-cron while the app runs; OS-level task documented for always-on users — configured on the settings page). Pipeline: criteria seeds → resolve seed companies to ATS boards → fetch → hard gates → 0–100 score → dedup (Job ID, then normalized company+title) → rows **at or above threshold** (default 70, settings slider) land as *Yet to apply*. Sub-threshold gate-passers go to a **per-run report** (score + reasons) with one-click rescue to the table. Re-runs insert only new Job IDs; user-edited rows are never overwritten.
- **Tailor Resumes:** batch over every row lacking a PDF → fetch JD → tailor from bullet store (**truthfulness rule: select/reorder/rephrase, never invent**) → render PDF → attach. **Generate all, review as batch**; any single row regenerable on demand. JD-fetch failure marks that row "tailoring failed: <reason>" and the batch continues.
- Search bar + filter + sort. Table = Phase 1's 14-field schema: Job Name, Company, Job ID, Job Link, Location, Salary, Source, Status (6-stage lifecycle, manually editable), Match Score, Date Scraped, Date Applied, Tailored Resume, Recruiter/Contact, Notes.
- Long-running actions are async jobs with visible progress — no frozen buttons.

### Pages 4–5 — 🔴 OPEN
Two more pages planned. Known so far: an **Interview Prep tool** (generates interview-prep HTML per job — rendered to PDF via the doc-gen pipeline; spec next after the Page 3 deep-dive). Settings expected to be the other; settings workshop covers: AI provider/key + Ollama model choice, workspace path, score threshold, profile re-synthesis behavior, criteria staleness/regeneration.

### Out of scope — v1 (explicit)
Auth/multi-user · OCR · auto-applier · email→status parsing (Phase 1 has it; port later) · outreach · Notion sync · mobile layout · hosted deployment.

## 5. Success criteria

**Product (Rithvik as user zero):** upload → profile.md → 15 questions → criteria.md → Search Jobs yields ≥10 threshold-passing scored jobs → one click tailors an ATS-clean one-page PDF per job. A second, different profile produces visibly different questions, filters, and results. Zero invented resume content.

**Portfolio:** public repo, README with architecture diagram + demo GIF, seeded demo mode (no real PII), clone-and-run in 5 minutes, CI (lint + unit + e2e) green on every push. Resume line reads full-stack SDE, no QA framing.

## 6. Constraints, dependencies, edge cases

**Constraints:** $0 infra (free tiers/local) · LLM provider-swappable · no real PII in repo (synthetic demo data; real docs/keys gitignored — Phase 1 git rule) · project folder `DEV HQ/naukri-lagaa/` (rename with final name).

**Dependencies:** Groq key or local Ollama · ATS API shapes (Phase 1 fixtures exist) · ports of: `discover.py` gates+scoring, `scoring-spec.md`, `render_resume.py` rules, `2026-06-20-ats-api-reference.md`.

**Edge cases:** parse-fail fallback (paste text) · hallucination caught at profile review gate · criteria yielding zero seeds/jobs → explain which gate killed everything · missing salary → DEFER neutral, never auto-reject on missing data · skip-loop must still converge at exactly 15 answered · seed company whose ATS can't be detected → listed in run report as "unsupported source", not silently dropped.

## 7. Build plan

| # | Milestone | Contents | Demo checkpoint |
| :-- | :-- | :-- | :-- |
| 0 | Scaffold | Nx monorepo (Angular standalone+Signals, NestJS, Prisma/SQLite, Zod boundary, ESLint/Prettier/Jest), CI, AIProvider (Ollama default + Hosted opt-in), headless-browser decision (Playwright-only vs +Puppeteer) | Clone → `npm run start` serves hello-world |
| 1 | Data core | Prisma schema (User, Profile, Criteria, Job, ResumeArtifact, JobRun), workspace-folder file layer, seed script | Seeded DB + workspace visible via API |
| 2 | Page 1 | Upload/parse (pdf-parse/mammoth), profile + bullet-store synthesis, review/edit gate, re-synthesis on new upload | Real resume in → reviewed profile.md out |
| 3 | Page 2 | Adaptive interview (state machine, skip-and-return, progress, hard-stop 15), criteria synthesis | Two different profiles → visibly different interviews |
| 4 | Discovery engine | JobSource interface; ATS adapters ported + unit-tested against Phase 1 fixtures; seed-company→ATS resolution; gates + scoring; threshold + run report; async runner | Search Jobs fills table with scored real jobs |
| 5 | Page 3 UI | Charts, table, search/filter/sort, status edit, run-report view, progress indicators | Tracker usable day-to-day |
| 6 | Tailoring | JD fetch, truthful tailoring prompt, PDF render, batch attach + per-row regenerate | One click → batch of ATS PDFs |
| 7 | Portfolio polish | README/diagram/GIF, demo mode, e2e happy path, LinkedIn flag + ToS note, repo public | Recruiter can clone-and-run in 5 min |

Pages 4–5 slot in after their spec — likely between 5 and 7.

## 8. Open items

1. 🔴 **Page 3 deep-dive** — next discussion (Rithvik's queue: Page 3, then Interview Prep).
2. 🔴 **Interview Prep tool spec** — per-job prep HTML→PDF; scope, content, trigger unknown.
3. 🔴 **Settings workshop** — profile re-synthesis toggle, criteria staleness/regeneration, threshold slider, AI provider/keys + model choice, workspace path, search scheduler config.
4. 🟡 **Final name** — "Naukri Lagaa" held for now; naming workshop before repo publication.
5. 🟡 **Chart #2** — deferred, low priority.
