# Implementation Roadmap

## Current milestone: Manual URL/document ingestion

Route operator-supplied URLs and supported documents through the existing shared ingestion and document-processing pipeline. Preserve provenance and deduplication; do not introduce autonomous discovery or external actions.

## Completed

- [x] Foundation: pnpm workspace, React/Vite operator UI, Fastify API, PostgreSQL, migrations, Docker Compose, and existing quality workflow.
- [x] Source Registry and operator-triggered RSS/Atom ingestion with run tracking, normalization, and deduplication.
- [x] Secure article fetching and Readability extraction with HTTP(S) validation, bounded redirects, timeout, response-type checks, streamed byte limits, and SSRF protections.
- [x] Deterministic Signal Engine v1 with source-document and evidence-excerpt linkage.
- [x] Entity & Relationship Layer v1 with heuristic organization mentions and evidence-backed relationships/review states.
- [x] Hypothesis Engine v1/v2 with recurring signal patterns, organization/category grouping, at least two distinct source documents, and evidence links.
- [x] Context Layer v1: generic context items with provenance, priority, confidence, lifecycle, validity, tags, retrieval, and operator review API.
- [x] Context Packages v1: task-specific selection of eligible context items and immutable snapshots with retrieval API.
- [x] Context Package integration in Research Loop: each bounded operator-triggered run persists a package/snapshot reference and passes only the package content to AI Runtime.
- [x] Opportunity Engine v1: structured opportunities, conservative economic-mechanism gate, and evidence snapshots.
- [x] Opportunity Validation and Research records: structured questions/plans, findings, evidence, unknowns, and conclusions.
- [x] Opportunity Scoring v1: immutable operator-assessed six-dimension snapshots with coverage and unknown handling.
- [x] Opportunity Ranking v1: deterministic advisory ordering using eligible score snapshots; no lifecycle changes.
- [x] Opportunity Feedback v1: append-only realized outcomes, metrics, and operator-entered lessons.
- [x] Opportunity Learning v1: recurring factors across distinct opportunities, explicit human review, and append-only review history.
- [x] AI Runtime v1: provider-neutral structured generation contract, Anthropic adapter, versioned prompts, bounded timeout/retry, execution logs, token usage, and optional cost estimate.
- [x] Research Loop v1/v2: one bounded operator-triggered cycle over stored opportunity evidence, linked external source documents, and accepted Learning Insights; findings remain unverified pending operator review.
- [x] Experiment Tracker v1: draft → explicit operator approval → start → immutable result; completion atomically appends linked Opportunity Feedback.
- [x] Operator Experiment Workflow v1: opportunity-scoped UI, editable buyer-demand/pricing/operational-feasibility templates, explicit approval/start controls, immutable result submission, and completed-result visibility.\n- [x] Manual URL/document ingestion: operator URLs use the shared secure article processor; TXT/Markdown uploads are normalized, SHA-256 deduplicated, and stored with provenance.

## Current implementation limitations

- Signal and entity extraction are deterministic heuristics; false positives are expected and require review.
- Entity mentions are not globally resolved or guaranteed to identify the same real-world organization.
- Entity-aware hypotheses do not establish causation, customer demand, or a validated business opportunity.
- Opportunity generation uses a conservative heuristic economic-mechanism gate; economics remain unknown/null until supported by evidence.
- Scheduled source collection is not implemented.
- General manual URL/document ingestion into the shared ingestion pipeline is not complete.
- Research Loop packages are bounded by item counts and a serialized-size budget; only active, currently valid Context Items and accepted Learning Insights are eligible.
- External Research Connector accepts operator-supplied URLs only; it does not discover URLs or autonomously search the web.
- AI Runtime currently ships one concrete provider adapter (Anthropic). Cost is estimated only when explicit token rates are configured.
- Experiment Tracker records and governs tests; the application does not perform real-world experiments or external actions on the operator's behalf.

## Next milestones

| Milestone | Deliverable | Exit evidence |
|---|---|---|
| Context Package Integration in Research Loop | Assemble bounded research context through the existing Context Package mechanism and associate each run with an immutable snapshot | Research runs are reproducible; package/snapshot identity and provenance are traceable; tests cover eligibility, bounds, and failure paths |
| Manual URL/document ingestion | Route operator-supplied URLs and supported documents through the shared ingestion/document pipeline | Persisted normalized documents retain provenance, deduplicate correctly, and can be linked to downstream signals/research |
| Scheduled source collection | Add bounded scheduling for enabled registered sources with run tracking and safe retry behavior | Due sources are collected predictably; failures are observable; duplicate ingestion remains idempotent |
| Learning evaluation from verified experiment outcomes | Improve evidence quality and reporting for recurring factors without automatic policy changes | Insights expose sample size, outcome basis, uncertainty, and review history; operator retains acceptance authority |
| Entity resolution improvements | Introduce reviewable canonical entity matching only when supported by evidence and tests | Candidate merges retain provenance, confidence, and reversible human review |

## Delivery and autonomy policy

- Work one small, coherent milestone at a time.
- Inspect the current default branch, implementation, tests, and documentation before changes.
- Use a dedicated branch and focused pull request.
- Run existing quality checks and update documentation.
- Do not create new CI workflows unless explicitly requested.
- Do not merge pull requests without explicit operator confirmation.
- Do not permit AI to spend money, purchase, contact customers, publish, execute external experiments, change Opportunity statuses/scores/ranking weights/generation rules, or automatically accept Learning Insights.
- Do not mark a milestone complete without implementation and verification evidence.
