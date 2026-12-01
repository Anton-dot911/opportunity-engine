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

Implemented: source registry; operator-triggered RSS/Atom ingestion; document normalization and deduplication; deterministic signal/entity extraction; evidence-linked hypotheses; generic Context Layer and immutable Context Packages; structured opportunities; validation and research records; immutable operator score snapshots; deterministic ranking; append-only feedback; human-reviewed Learning Insights; provider-neutral AI Runtime v1 with an Anthropic adapter; bounded operator-triggered Research Loop v1/v2; and an operator-approved Experiment Tracker with an operator-facing workflow, immutable results, and feedback linkage.

Remaining MVP gap: scheduled source collection. These are not represented as completed capabilities.

Out of scope: unrestricted autonomous browsing; autonomous spending, purchases, payments, outreach, or publishing; automatic opportunity status/score/ranking policy changes; autonomous acceptance of Learning Insights; model training; a large multi-agent framework; microservices/Kubernetes; and a mandatory vector database before retrieval needs justify it.

## 4. Functional requirements

- F01 Source management: add, edit, enable, disable sources.
- F02 Collection: fetch RSS/Atom and accept manual URLs/documents.
- F03 Document pipeline: normalize, deduplicate, store, preserve provenance.
- F04 Signal detection: extract candidate signals with type, confidence, and evidence.
- F05 Context layer: typed, versioned items with provenance and lifecycle.
- F06 Relationships: connect signals, entities, and context items.
- F07 Hypothesis engine: generate falsifiable hypotheses from signals and context.
- F08 Opportunity engine: structure a business case and value-capture mechanism.
- F09 Validation: track evidence, assumptions, unknowns, risks, and research tasks.
- F10 Ranking: calculate transparent scores from explicit criteria.
- F11 Research loop: execute bounded research tasks using reproducible context and persist reviewable findings.
- F12 Opportunity feed: filter and sort opportunities.
- F13 Opportunity detail: inspect evidence, economics, uncertainty, risks, and history.
- F14 Dashboard: show pipeline health and items requiring review.
- F15 Experiments: record operator-approved tests, actual outcomes, and lessons.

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

### Phase 1 — Discovery and document processing (partially complete)
Source registry, operator-triggered RSS/Atom collection, normalization, deduplication, secure article fetching/extraction, and provenance are implemented. Manual URL intake and TXT/Markdown uploads are implemented; scheduled collection remains outstanding.

### Phase 2 — Signal, entity, and hypothesis detection (implemented v1/v2)
Deterministic candidate signal extraction, evidence-linked organization mentions/relationships, and entity/category hypotheses requiring at least two distinct source documents. Extraction remains heuristic and does not prove causation or demand.

### Phase 3 — Context Layer (foundation implemented)
Generic context items, provenance, priority/confidence, lifecycle/validity, retrieval, task-specific Context Packages, and immutable snapshots are implemented. Context Package assembly is integrated into Research Loop with a recorded immutable snapshot reference.

### Phase 4 — Opportunity and validation (implemented v1)
Structured opportunities with conservative economic-mechanism gate and evidence snapshots; validation/research records for evidence, findings, unknowns, and conclusions.

### Phase 5 — Scoring, ranking, feedback, and learning (implemented v1)
Immutable operator score snapshots, deterministic ranking, append-only realized-outcome feedback, recurring Learning Insight candidates, and mandatory human review.

### Phase 6 — AI Runtime and bounded Research Loop (implemented v1/v2)
Provider-neutral AI contract, Anthropic adapter, structured output validation, prompt versioning, bounded timeout/retry, execution logs, token tracking, and one operator-triggered research cycle. Research Loop assembles a bounded immutable Context Package from opportunity evidence, processed operator-supplied documents, accepted Learning Insights, and eligible active Context Items. Each run records the package identity and selection provenance. Findings remain unverified pending operator review.

### Phase 7 — Experiment Tracker and operator workflow (implemented v1)
Draft → explicit operator approval → start → immutable result. Completion atomically appends linked Opportunity Feedback. The UI supports controlled editable templates and result capture. The application does not execute external experiments.

## 9. End-to-end capability and remaining gaps

The implemented path supports source registration and RSS/Atom ingestion → provenance-linked documents → evidence-linked signals and hypotheses → conservative opportunity creation → validation/research → deterministic scoring/ranking → operator-approved experiment → immutable actual result → append-only feedback → reviewed Learning Insights.

This is a working set of connected capabilities, not yet a fully automated continuous discovery loop. General manual URL/document ingestion and scheduled source collection remain incomplete.

## 10. Engineering rules

Strict TypeScript; runtime validation at boundaries; domain logic independent of UI and provider SDKs; migrations for schema changes; idempotent ingestion; structured logs with run IDs; schema-validated AI output; no fabricated evidence; unit and integration tests; small reviewable changes; docs updated with behavior. Do not add infrastructure without a concrete requirement. Do not create new CI workflows unless explicitly requested.

## 11. Definition of Done

Implementation exists; types and runtime validation are present; relevant tests pass; failure paths are handled; provenance/auditability are preserved; documentation is updated; feature is verified in the running app or automated test. Changes are delivered through a focused pull request and are not merged without explicit operator confirmation.

## 12. Current status after PR #34

- Foundation: complete.
- Discovery: RSS/Atom ingestion, feed-entry normalization, deduplication, secure article fetch/extraction, and document persistence are implemented. Scheduled collection and general manual URL/document ingestion remain outstanding.
- Signal/Entity Layer: deterministic heuristic candidate signals, organization mentions, and evidence-linked relationships with review states are implemented. Global entity resolution is not implemented.
- Hypothesis Engine v1/v2: recurring signal patterns are grouped by organization and category, with a minimum of two distinct source documents and linked evidence. These are research leads, not proof of causation, demand, or opportunity viability.
- Context Layer: generic Context Items with provenance, priority/confidence, lifecycle/validity, Context Packages, retrieval, and immutable Snapshots are implemented.
- Opportunity Engine: structured Opportunity records, conservative creation gate, evidence snapshots, and lifecycle API are implemented.
- Validation/Research: structured questions, findings, evidence, unknowns, and conclusions are supported.
- Scoring/Ranking: immutable operator score snapshots across six dimensions, explicit unknown handling, and deterministic ranking are implemented. Ranking does not change status.
- Feedback/Learning: append-only actual outcomes and metrics; recurring Learning Insight candidates; human review and append-only review history. Accepted insights can be used as optional research context.
- AI Runtime v1: provider-neutral contract, Anthropic adapter, structured output validation, prompt versioning, bounded timeout/retry, execution logs, token usage, and optional cost estimation.
- Research Loop v1/v2: operator-triggered bounded cycle over opportunity evidence, linked external source documents, and accepted Learning Insights. External URLs must be supplied by the operator; findings remain unverified until reviewed.
- Experiment Tracker v1: operator-approved lifecycle, immutable result, and atomic append-only feedback linkage.
- Operator Experiment Workflow v1: opportunity-scoped UI, editable buyer-demand/pricing/operational-feasibility templates, explicit approval/start, result capture, and completed-result display.
- Context Package integration: Research Loop creates a bounded immutable package snapshot for each run and persists its identity and selection metadata.\n- Manual URL/document ingestion: operator URLs enter the existing secure article-processing pipeline; TXT/Markdown uploads are normalized, SHA-256 deduplicated, and stored with provenance.

## 13. Next implementation step

Implement general operator URL/document ingestion through the shared ingestion and document-processing pipeline. Reuse the existing safe HTTP fetching, normalization, deduplication, and provenance mechanisms rather than creating a parallel research-only ingestion path.

Acceptance criteria:
- Operator-supplied URLs and supported document types enter the shared document pipeline.
- Persisted documents retain source URL, canonical URL, content hash, fetch metadata, and processing state.
- Repeated submissions are idempotent and deduplicate correctly.
- Ingested documents can be linked to signals, opportunity evidence, and Research Loop packages.
- Input validation, file/type/size limits, SSRF protections, and failure states are tested.
- Existing quality checks pass; no new CI workflow is introduced.
