# Implementation Roadmap

## Current milestone: Experiment Tracker v1

### Completed
- [x] Foundation: workspace, PWA, API, PostgreSQL, migrations, CI.
- [x] Source registry and RSS/Atom parsing/ingestion with run tracking.
- [x] Document processing: secure fetch, extraction, normalized content, retryable lifecycle.
- [x] SSRF hardening with DNS validation/pinning and redirect revalidation.
- [x] Deterministic Signal Engine v1; signals retain source document and evidence excerpt.
- [x] Entity & Relationship Layer v1; organization mentions and explicit relationships retain evidence and pending-review status.
- [x] Hypothesis Engine v1: recurring signal-category clusters, minimum two distinct documents, draft hypotheses with assumptions, mechanism, falsification criteria, confidence ceiling, and evidence links.
- [x] Context Layer v1: generic context items with provenance, priority, confidence, lifecycle, validity, tags, retrieval, and operator review API.
- [x] Context Packages v1: dynamic, task-specific selection of active context items with immutable snapshots and retrieval API.
- [x] Hypothesis Engine v2: group signals by organization and category; require two distinct documents; persist hypothesis-to-entity links and linked signal evidence.
- [x] Opportunity Engine v1: structured opportunity records with explicit economic-mechanism gate and evidence snapshots.
- [x] Opportunity Validation v1: bounded validation plans, outcomes, findings, evidence, budget and timebox.
- [x] Opportunity Research v1: one research record per opportunity with questions, findings, evidence, unknowns and conclusion.
- [x] Opportunity Scoring v1: immutable operator-assessed score snapshots with six weighted dimensions and coverage handling.
- [x] Opportunity Ranking v1: deterministic read-time ranking using latest eligible scores; no lifecycle changes.
- [x] Opportunity Feedback v1: append-only realized outcomes, metrics and operator-entered factors.
- [x] Opportunity Learning v1: recurring factors across distinct opportunities, explicit human review and append-only review history.
- [x] AI Runtime v1: provider-neutral structured generation interface, Anthropic adapter, versioned prompts, timeout/retry, execution logs, token tracking and optional cost estimate.
- [x] Research Loop v1 first controlled cycle: operator-triggered one-iteration research over stored evidence and accepted Learning Insights; validates evidence references and records an advisory next action.
- [x] Research Loop v2 evidence analysis: include provenance-linked external source excerpts in bounded AI context, validate source citations, and keep every generated finding unverified pending operator review.
- [x] Experiment Tracker v1: operator-approved experiment lifecycle, immutable result record, and automatic append-only feedback linkage.
- [x] Operator Experiment Workflow v1: opportunity-scoped experiment workspace, editable buyer-demand/pricing/operational-feasibility templates, explicit approval/start controls, immutable result submission, and completed-result visibility.

### Current implementation limitations
- Signal and entity extraction are deterministic heuristics; false positives are expected and require review.
- Entity extraction remains heuristic; entity mentions are not yet globally resolved or guaranteed to identify the same real-world organization.
- Entity-aware hypotheses associate recurring signals with an organization, but do not establish causation, customer demand, or a validated business opportunity.
- Hypotheses are generic candidate patterns, not validated business cases.
- Opportunity Engine v1 is deterministic; the initial mechanism gate is heuristic and intentionally conservative. Economics are unknown/null until supported by evidence.
- Manual URL/document ingestion and scheduled collection remain future work.
- Context Package creation/retrieval exists, but current Research Loop consumes the opportunity evidence snapshot and accepted Learning Insights directly; broader package-based context assembly remains a follow-up.
- External Research Connector v1 accepts operator-supplied URLs only. Research Loop v2 analyzes linked documents on the next operator-triggered cycle; it does not discover URLs or fetch sources autonomously.
- AI Runtime v1 currently ships one concrete provider adapter (Anthropic); the provider-neutral contract/factory is in place for additional adapters. Cost is estimated only when explicit token rates are configured.

### Next milestones
| Operator Experiment Workflow v1 | Opportunity-scoped UI for controlled templates, explicit approval/start, and immutable result entry | Operator can manage the lifecycle without API calls; no autonomous external action is triggered |
| Milestone | Deliverable | Exit evidence |
|---|---|---|
| Hypothesis Engine v2 completion | Contradiction handling, richer evidence roles, and context-package consumption | Hypotheses expose supporting/contradicting evidence and reproducible context snapshot |
| Opportunity Engine v1 | Structured opportunity records with conservative economic-mechanism gate | API creates records only for hypotheses with an explicit mechanism; otherwise leaves them research-only |
| Opportunity Engine | Structured business case and value capture | Opportunity includes target, mechanism, economics, risks, unknowns |
| Validation | Research tasks and evidence updates | Unknowns marked supported/contradicted/unresolved |
| Ranking | Explainable deterministic scores | Reproducible score breakdown |
| External Research Connector v1 | Operator-supplied URL intake with host allowlist, secure retrieval, extraction and opportunity provenance | Retrieved documents are persisted and linked to the selected research record; duplicates are suppressed |
| Research Loop v2 | Analyze operator-retrieved source documents with provenance and review gates | Each finding cites supplied source IDs; no finding is auto-verified; context size and iteration limits are enforced |
| Experiment Tracker v1 | Draft → explicit approval → start → immutable result; result creates linked feedback for Learning | Only approved experiments can start; completed results appear in Feedback and are eligible for reviewed Learning Insights |

## Delivery policy

Work one milestone at a time. Keep changes small and reviewable. Do not mark tasks complete without verification evidence. Update PLAN.md and this roadmap as milestones are completed. Defer optimization until profiling or a concrete requirement justifies it.
