# Opportunity Engine — Implementation Plan

## 1. Vision

Build an evidence-driven system that discovers, explains, validates, and prioritizes economically meaningful opportunities. This is not a generic chatbot that generates business ideas. It is a research system that converts fragmented information into traceable hypotheses and actionable opportunities, then learns from measured real-world outcomes.

Core loop: Collect → Normalize → Detect → Context → Hypothesize → Validate → Rank → Experiment → Learn.

## 2. Principles

1. Evidence before conclusions; every material claim links to evidence or is marked as an assumption.
2. Separate facts, signals, hypotheses, assumptions, decisions, and risks.
3. Make economics explicit: revenue, costs, margin, capital, payback, and time-to-test when known.
4. AI is not numerical truth; calculations, scoring, ranking, and lifecycle transitions are deterministic and tested.
5. Shared context is versioned, provenance-linked, and reusable.
6. Consequential external actions require explicit operator approval.
7. AI, search, and ingestion providers are replaceable adapters.
8. Start with a modular monolith; split services only when justified.
9. Bound autonomy with budgets, timeouts, retries, iteration limits, and stop conditions.
10. Preserve traceability, immutable snapshots, and audit history.

## 3. MVP scope

Implemented: source registry; operator-triggered RSS/Atom ingestion; document normalization and deduplication; deterministic signal/entity extraction; evidence-linked hypotheses; generic Context Layer and immutable Context Packages; structured opportunities; validation and research records; immutable operator score snapshots; deterministic ranking; append-only feedback; experiment-backed, human-reviewed Learning Insights with descriptive statistical summaries and provenance drill-down; provider-neutral AI Runtime v1 with an Anthropic adapter; bounded operator-triggered Research Loop v1/v2; and an operator-approved Experiment Tracker with immutable results and feedback linkage.

Scheduled source collection is implemented: enabled RSS/Atom sources can opt into bounded polling with run history and capped retry backoff.

Out of scope: unrestricted autonomous browsing; autonomous spending, purchases, payments, outreach, or publishing; automatic opportunity status/score/ranking policy changes; autonomous acceptance of Learning Insights; model training; a large multi-agent framework; microservices/Kubernetes; and a mandatory vector database before retrieval needs justify it.

## 4. Functional requirements

- F01 Source management and scheduled collection.
- F02 RSS/Atom collection and manual URL/document intake.
- F03 Document normalization, deduplication, storage, and provenance.
- F04 Deterministic signal/entity extraction with evidence.
- F05 Generic, versioned Context Layer with provenance and lifecycle.
- F06 Evidence-backed relationships and hypotheses.
- F07 Conservative opportunity structuring and explicit value capture.
- F08 Validation and research records for evidence, unknowns, and conclusions.
- F09 Immutable operator score snapshots and deterministic ranking.
- F10 Bounded operator-triggered Research Loop.
- F11 Append-only feedback and experiment-backed Learning Insights.
- F12 Operator-approved experiment lifecycle and immutable results.
- F13 Learning review, statistical evaluation, and evidence provenance drill-down.
- F14 Canonical entity resolution with reviewable identity-match candidates and reversible human decisions.

## 5. Opportunity definition

An opportunity must state: the imbalance/problem; target participant; proposed value capture; mechanism; supporting evidence; assumptions; unknowns; economics with units/currency; risks; and the smallest useful validation step. Mechanisms may include brokerage, arbitrage, automation, resale, aggregation, substitution, productization, distribution, cost reduction, or other explicit mechanisms.

A hypothesis is not a validated opportunity. Opportunity creation remains conservative and requires evidence-linked support plus an explicit economic mechanism. Unknown economics remain unknown rather than being fabricated.

## 6. Logical modules

Source Registry; Ingestion; Document Pipeline; Signal Engine; Entity and Relationship Layer; generic Context Layer; Context Package Assembly; Hypothesis Engine; Opportunity Engine; Validation Engine; Ranking Engine; Research Orchestrator; Experiment Tracker; Learning; AI Runtime. These are logical modules, not separate deployable services.

## 7. Explainable scoring

The current scoring implementation stores immutable operator-assessed snapshots across six dimensions with explicit coverage and unknown-value handling. Ranking deterministically orders eligible snapshots and does not change opportunity lifecycle state. Any future dimension/weight changes require an explicit, reviewed policy change; AI cannot change weights or scores.

## 8. Implementation phases and exit criteria

### Phase 0 — Foundation (complete)
Application skeleton, strict TypeScript, workspace, validated environment configuration, PostgreSQL migrations, API health endpoint, Docker Compose, and existing quality workflow.

### Phase 1 — Discovery and document processing (complete)
Source registry, operator-triggered and scheduled RSS/Atom collection, normalization, deduplication, secure article fetching/extraction, provenance, manual URL intake, and TXT/Markdown uploads are implemented.

### Phase 2 — Signal, entity, and hypothesis detection (implemented v1/v2)
Deterministic candidate signal extraction, evidence-linked organization mentions/relationships, and entity/category hypotheses requiring at least two distinct source documents. Extraction remains heuristic and does not prove causation or demand.

### Phase 3 — Context Layer (foundation implemented)
Generic context items, provenance, priority/confidence, lifecycle/validity, retrieval, task-specific Context Packages, and immutable Snapshots are implemented. Context Package assembly is integrated into Research Loop with a recorded immutable snapshot reference.

### Phase 4 — Opportunity and validation (implemented v1)
Structured opportunities with conservative economic-mechanism gate and evidence snapshots; validation/research records for evidence, findings, unknowns, and conclusions.

### Phase 5 — Scoring, ranking, feedback, and learning (implemented v1/v2)
Immutable operator score snapshots, deterministic ranking, append-only realized-outcome feedback, experiment-backed Learning Insight candidates, descriptive outcome rates and Wilson intervals, mandatory human review, append-only review history, and drill-down to supporting experiment results and opportunity records.

### Phase 6 — AI Runtime and bounded Research Loop (implemented v1/v2)
Provider-neutral AI contract, Anthropic adapter, structured output validation, prompt versioning, bounded timeout/retry, execution logs, token tracking, and one operator-triggered research cycle. Research Loop assembles a bounded immutable Context Package from opportunity evidence, processed operator-supplied documents, accepted Learning Insights, and eligible active Context Items. Each run records the package identity and selection provenance. Findings remain unverified pending operator review.

### Phase 7 — Experiment Tracker and operator workflow (implemented v1)
Draft → explicit operator approval → start → immutable result. Completion atomically appends linked Opportunity Feedback. The UI supports controlled editable templates and result capture. The application does not execute external experiments.

## 9. End-to-end capability and remaining gaps

The implemented path supports source registration and collection → provenance-linked documents → evidence-linked signals and hypotheses → conservative opportunity creation → validation/research → deterministic scoring/ranking → operator-approved experiment → immutable actual result → append-only feedback → reviewed Learning Insights with supporting experiment and opportunity drill-down.

This is a connected operator-assisted workflow, not an autonomous continuous discovery loop. External research URLs remain operator-supplied, and scheduled source collection is opt-in and bounded.

## 10. Engineering rules

Strict TypeScript; runtime validation at boundaries; domain logic independent of UI and provider SDKs; migrations for schema changes; idempotent ingestion; structured logs with run IDs; schema-validated AI output; no fabricated evidence; unit and integration tests; docs updated with behavior. Do not add infrastructure without a concrete requirement. Do not create new CI workflows unless explicitly requested.

## 11. Definition of Done

Implementation exists; types and runtime validation are present; relevant tests pass; failure paths are handled; provenance/auditability are preserved; documentation is updated; feature is verified in the running app or automated test. Changes are delivered through a focused pull request and are not merged without explicit operator confirmation.

## 12. Current implementation status

- Discovery: RSS/Atom ingestion, secure article processing, manual URL/document intake, scheduled collection with bounded retries, run history, and provenance.
- Signal/Entity Layer: deterministic heuristic candidate signals, organization mentions, and evidence-linked relationships with review states. Canonical entity resolution now proposes conservative candidates only when organization names become identical after removing a recognized legal suffix; each candidate retains recent source-mention evidence. No automatic entity merge occurs.
- Hypothesis Engine: recurring signal patterns grouped by organization/category with distinct-document evidence; these are research leads, not proof of demand or viability.
- Context Layer: generic context items, provenance, lifecycle, retrieval, task-specific packages, and immutable snapshots integrated into Research Loop.
- Opportunity/Validation: structured opportunities, conservative economic-mechanism gate, evidence snapshots, validations, research findings, unknowns, and conclusions.
- Scoring/Ranking: immutable operator score snapshots across six dimensions and deterministic advisory ranking; no lifecycle changes.
- AI Runtime/Research Loop: provider-neutral runtime with Anthropic adapter, structured output validation, prompt versioning, bounded execution, logs, token usage, and operator-triggered research.
- Experiments: explicit operator approval and start, one immutable result, atomic append-only feedback, and controlled operator UI.
- Learning: experiment-backed recurring factors across distinct opportunities; descriptive sample/outcome summaries, Wilson intervals, uncertainty labels, human review, and append-only review history. Evidence drill-down exposes supporting experiment results, associated opportunities, actual metrics, findings, and evidence payloads.
- Autonomy boundaries: no autonomous execution of real-world experiments, spending, customer contact, publication, score/ranking changes, opportunity lifecycle changes, or automatic Learning Insight acceptance.

## 13. Next implementation step

Add an operator review surface for canonical entity match candidates, with explicit accept/reject actions and reversible decisions. Candidate identity suggestions must remain distinct from confirmed entity identity.
