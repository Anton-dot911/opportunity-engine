# Opportunity Experiment Tracker v1

## Purpose

Track operator-approved real-world tests for a specific Opportunity. An experiment is not the same as a research task: it records a falsifiable test, execution boundary, success criteria, and observed outcome.

## Lifecycle

1. Create an experiment. It is always saved as `draft`; creation does not authorize execution.
2. Explicitly approve it with `POST /api/experiments/:id/approve`. The operator identity and approval timestamp are recorded.
3. Start it with `POST /api/experiments/:id/start`. Only an approved experiment can start.
4. Record one result with `POST /api/experiments/:id/results`. Only an in-progress experiment can be completed. The result is immutable and the experiment becomes `completed`.

Allowed states: `draft`, `approved`, `in_progress`, `completed`, `cancelled`. There is no API for arbitrary status updates.

## Data captured

- Opportunity and optional related Validation.
- Title, hypothesis, method, and measurable success criteria.
- Optional budget estimate and required ISO 4217-style three-letter currency code when a budget is supplied.
- Timebox from 1 to 365 days.
- Approval identity/timestamp, start and completion timestamps.
- One result: `confirmed`, `not_confirmed`, or `inconclusive`; actual metrics with name/value/unit/period; operator-entered success/failure factors, findings, evidence, and occurrence time.

## Feedback and Learning integration

Completing an experiment atomically writes:
- one immutable `opportunity_experiment_results` record;
- one append-only `opportunity_feedback` record linked by `experiment_id`;
- the experiment transition to `completed`.

Result mapping to the existing Feedback contract:
- `confirmed` → `achieved`;
- `not_confirmed` → `not_achieved`;
- `inconclusive` → `unknown`.

This makes experiment observations available to the existing deterministic Learning Insights generator without creating a parallel learning pipeline. Learning candidates still require the existing human review process.

## API

- `POST /api/opportunities/:id/experiments` — create a draft.
- `GET /api/opportunities/:id/experiments` — list experiments for an opportunity.
- `POST /api/experiments/:id/approve` — explicit approval; body: `{ "approvedBy": "operator" }`.
- `POST /api/experiments/:id/start` — start an approved experiment.
- `POST /api/experiments/:id/results` — record the result and complete the experiment.

## Safety boundaries

- The system records and tracks experiments; it does not perform purchases, payments, customer contact, publishing, or other external actions.
- Approval and start are separate explicit operator actions.
- Results are operator-supplied; the system does not fabricate or infer actual metrics.
- Results do not automatically change Opportunity status, economics, scores, score weights, or ranking.
- No AI-generated experiment is executed automatically.
- Feedback is appended only when an operator submits a result for an in-progress experiment; Learning Insight generation and acceptance remain separate.

## Limitations

- v1 supports one final result per experiment. Corrections require a future explicit superseding-result design; the stored result is not overwritten.
- There is no scheduler, automatic budget enforcement, or execution integration with external systems. Budget and timebox are recorded for operator control, not enforced as payments or timers.
