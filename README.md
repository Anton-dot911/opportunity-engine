# Opportunity Engine

An evidence-driven system for discovering, analyzing, validating, and prioritizing real business opportunities, then learning from measured outcomes. It is not an idea generator or a general-purpose chat application.

Core loop: **Collect → Normalize → Detect → Context → Hypothesize → Validate → Rank → Experiment → Learn.**

## Requirements

- Node.js 22+
- pnpm 10+
- Docker Desktop or Docker Engine

## Local development

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm db:migrate
pnpm dev
```

- Web: http://localhost:5173
- API health: http://localhost:4000/api/health

## Implemented capabilities

- **Discovery and ingestion:** source registry; operator-triggered and scheduled RSS/Atom collection; manual URL intake through secure article processing; TXT/Markdown uploads; provenance and URL/content-hash deduplication.
- **Scheduled collection:** opt-in RSS/Atom intervals, bounded batches, database-safe claims, observable run history, and capped exponential retry backoff.
- **Document processing:** bounded HTTP(S) fetching, redirect and response limits, SSRF protections, Readability extraction, normalized text, metadata, and provenance.
- **Signal and entity layer:** deterministic heuristic candidate signals; organization mentions and evidence-linked relationships with review states.
- **Hypothesis engine:** recurring signal patterns grouped by organization/category, minimum two distinct source documents, and evidence links. Hypotheses are research leads, not proof of demand or causation.
- **Context Layer:** generic context items, provenance, priority/confidence, lifecycle/validity, task-specific Context Packages, retrieval, and immutable snapshots.
- **Opportunity engine:** structured opportunity records, conservative economic-mechanism gate, evidence snapshots, and lifecycle API.
- **Validation and research:** structured questions, findings, evidence, unknowns, conclusions, and bounded operator-triggered research.
- **Scoring and ranking:** immutable operator-assessed six-dimension score snapshots, explicit unknown handling, and deterministic advisory ranking. Ranking does not change lifecycle status.
- **Feedback and Learning:** append-only realized outcomes and metrics; recurring Learning Insight candidates; mandatory human review and append-only review history.
- **AI Runtime:** provider-neutral contract, Anthropic adapter, structured output validation, prompt versioning, bounded timeout/retry, execution logs, token tracking, and optional cost estimation.
- **Research Loop v1/v2:** one bounded operator-triggered cycle using an immutable Context Package snapshot assembled from opportunity evidence, processed operator-supplied documents, accepted Learning Insights, and eligible active Context Items. Each run records its package ID and selection provenance; package size and item counts are bounded. Findings remain unverified until reviewed.
- **Experiment Tracker and operator workflow:** draft → explicit operator approval → start → immutable result; result completion atomically appends linked feedback. The UI provides editable buyer-demand, willingness-to-pay, and operational-feasibility templates. The application does not perform external experiments.

## Current limitations

- Signal/entity extraction is heuristic; global entity resolution is not implemented.
- Hypotheses do not establish causation, customer demand, or opportunity viability.

- External Research Connector accepts operator-supplied URLs only; there is no autonomous URL discovery or web search.
- Anthropic is the only concrete AI provider adapter currently implemented.
- Experiment execution remains an operator responsibility.

## API overview

- `GET /api/health` — API process health.
- `GET /api/sources`, `POST /api/sources` — list and register sources. Optional `pollingIntervalSeconds` enables RSS/Atom scheduling.
- `GET /api/sources/:id/runs?limit=20` — inspect recent ingestion runs and whether each was manual or scheduled.
- `POST /api/sources/:id/ingest` — manually collect a registered RSS/Atom source.
- `POST /api/ingestion/url` — queue one operator-supplied URL in the shared document pipeline.
- `POST /api/ingestion/upload` — store a plain-text or Markdown document (maximum 100,000 characters).
- `POST /api/opportunities/:id/research/documents` — link a processed document to an opportunity research record for Research Loop context.
- `POST /api/opportunities/:id/research/documents` — link a processed document to an opportunity research record for inclusion in Research Loop context.
- `POST /api/documents/process` — process pending URL documents using the shared secure fetch/extraction worker.
- `POST /api/ingestion/url` — queue one operator-supplied URL in the shared document pipeline.
- `POST /api/ingestion/upload` — store a plain-text or Markdown document (maximum 100,000 characters).
- `POST /api/documents/process` — process pending URL documents using the shared secure fetch/extraction worker.
- `POST /api/signals/extract`, `POST /api/entities/extract` — extract candidate signals and entity relationships.
- `POST /api/hypotheses/generate` — generate evidence-linked draft hypotheses.
- `POST /api/opportunities/generate` — conservatively create opportunities with an explicit economic mechanism.
- `POST/GET /api/opportunities/:id/validations` — manage validation records.
- `POST/GET /api/opportunities/:id/research`, `PATCH /api/research/:id` — manage structured research.
- `POST/GET /api/opportunities/:id/scores`, `GET /api/opportunities/ranking` — score snapshots and deterministic ranking.
- `POST/GET /api/opportunities/:id/feedback` — append realized outcomes and lessons.
- `POST/GET /api/opportunities/:id/experiments` — create drafts and list experiments.
- `POST /api/experiments/:id/approve`, `POST /api/experiments/:id/start`, `POST /api/experiments/:id/results` — operator-controlled experiment lifecycle and immutable result capture.
- `POST /api/learning/insights/generate`, `GET /api/learning/insights`, `PATCH /api/learning/insights/:id/review`, `GET /api/learning/insights/:id/reviews` — generate and review Learning Insight candidates.
- `POST /api/opportunities/:id/research/run` — run one bounded AI research cycle (requires configured AI provider).
- `POST /api/opportunities/:id/research/sources`, `GET /api/opportunities/:id/research/sources` — retrieve operator-supplied URLs under the configured host allowlist and list linked source records.

Source types: `url`, `rss`, `atom`, `upload`, `api`.

## Quality checks

```bash
pnpm typecheck
pnpm test
pnpm --filter @oe/api test:integration
pnpm build
```

The repository's existing quality workflow also runs database migrations and the checks above. Do not add CI workflows without an explicit requirement.

## Documentation

- [Implementation Plan](./PLAN.md)
- [Coding Agent Instructions](./CLAUDE.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Roadmap](./docs/ROADMAP.md)
- [Ingestion and security notes](./docs/INGESTION.md)

## Operating principles

Evidence before conclusions. AI is advisory, not numerical truth. Deterministic code owns calculations, scoring, ranking, and state transitions. Context and results retain provenance and history. Consequential decisions and external actions remain under operator control.
