# Implementation Roadmap

## Current milestone: Canonical entity match review

The first matching slice now creates deterministic candidates when organization names share the same normalized core after removing a recognized legal suffix. Candidates retain recent source-mention evidence and are available through read-only and scan API endpoints. No identity decision or merge is made automatically.

## Completed

- [x] Foundation: pnpm workspace, React/Vite operator UI, Fastify API, PostgreSQL, migrations, Docker Compose, and existing quality workflow.
- [x] Source Registry, operator-triggered and scheduled RSS/Atom ingestion, normalization, deduplication, and run history.
- [x] Secure article fetching and Readability extraction with bounded redirects, timeouts, response limits, and SSRF protections.
- [x] Deterministic Signal Engine and Entity/Relationship Layer with evidence-linked candidates and review states.
- [x] Hypothesis Engine with recurring signal patterns and distinct source-document evidence.
- [x] Generic Context Layer, Context Packages, immutable snapshots, retrieval, and Research Loop integration.
- [x] Structured Opportunity Engine with conservative economic-mechanism gate and evidence snapshots.
- [x] Validation and Research records for questions, findings, evidence, unknowns, and conclusions.
- [x] Immutable six-dimension operator score snapshots and deterministic advisory ranking.
- [x] Append-only Opportunity Feedback from operator-recorded outcomes.
- [x] Provider-neutral AI Runtime v1 with Anthropic adapter, structured output validation, prompt versioning, bounded timeout/retry, execution logs, token usage, and optional cost estimate.
- [x] Bounded operator-triggered Research Loop v1/v2 with immutable Context Package provenance.
- [x] Operator-approved Experiment Tracker: draft → approval → start → immutable result; completion atomically appends linked feedback.
- [x] Experiment-backed Learning Insights: recurring factors across distinct opportunities, descriptive outcome analysis, Wilson intervals, uncertainty labels, and mandatory human review.
- [x] Append-only Learning Insight review history.
- [x] Learning Evidence Drill-down: supporting experiment results, linked opportunities, hypothesis/method/success criteria, operator-recorded findings, metrics, factors, and evidence payloads.
- [x] Canonical Entity Match Candidates v1: deterministic legal-suffix normalization, idempotent candidate persistence, bounded evidence snapshots, and read/scan API.

## Current implementation limitations

- Signal and entity extraction are deterministic heuristics; false positives require review.
- Entity mentions are not globally resolved or guaranteed to identify the same real-world organization.
- Candidate generation only handles exact normalized-core matches after removing a recognized legal suffix; it intentionally does not use fuzzy similarity.
- A candidate is a review lead, not proof that two records identify the same legal entity.
- Hypotheses do not establish causation, customer demand, or opportunity viability.
- Economics remain unknown/null until supported by evidence.
- Research Loop uses bounded context packages and operator-supplied external URLs; it does not autonomously discover sources.
- AI Runtime currently has one concrete provider adapter (Anthropic); cost is estimated only when explicit token rates are configured.
- Experiment Tracker records and governs tests; the application does not perform real-world experiments or external actions.
- Learning outcome rates are descriptive; Wilson intervals do not establish causal effects or forecast future outcomes.

## Next milestones

| Milestone | Deliverable | Exit evidence |
|---|---|---|
| Canonical entity resolution — review | Candidate review UI with evidence drill-down and explicit accept/reject actions | Tests cover review decisions, evidence visibility, and no implicit merge |
| Canonical entity resolution — merge | Transactional merge with full provenance, reference migration, audit trail, and undo | Integration tests prove atomicity, reference preservation, and reversible merge |

## Delivery and autonomy policy

- Work one small, coherent milestone at a time.
- Inspect the current default branch, implementation, tests, and documentation before changes.
- Use a dedicated branch and focused pull request.
- Run existing quality checks and update documentation.
- Do not create new CI workflows unless explicitly requested.
- Do not merge pull requests without explicit operator confirmation.
- Do not permit AI to spend money, purchase, contact customers, publish, execute external experiments, change Opportunity statuses/scores/ranking weights/generation rules, or automatically accept Learning Insights.
- Do not mark a milestone complete without implementation and verification evidence.
