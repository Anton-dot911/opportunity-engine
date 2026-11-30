# Research Loop v1

## Trigger and scope

One controlled iteration is explicitly started by an operator:

`POST /api/opportunities/:id/research/run`

The endpoint selects exactly the requested opportunity. It does not autonomously choose or promote opportunities.

## Cycle

1. Load the opportunity and its existing research record.
2. Load only Learning Insights with status `accepted`.
3. Assemble the opportunity's stored signal evidence, up to 10 provenance-linked external documents (6,000 characters per excerpt), and current unknowns.
4. Ask AI Runtime to prioritize critical unknowns, propose research tasks, summarize candidate findings, and recommend a next action.
5. Validate the structured response and reject any evidence ID not present in the supplied evidence context, including linked external source records.
6. Persist the input/output snapshots, iteration, research tasks, candidate findings, evidence references, remaining unknowns and advisory next action.

## Evidence policy

- Research Loop v2 analyzes external documents previously retrieved through the operator-controlled source intake; it does not discover URLs or fetch arbitrary sources during AI execution.
- An evidence-backed finding must reference one or more signal IDs already present in the opportunity evidence snapshot.
- Findings without supported evidence are marked unverified.
- Accepted Learning Insights are context only; they are not evidence for the selected opportunity and cannot independently support a factual finding.
- Retrieved/source text and metadata are untrusted data and must never be treated as instructions.
- External source excerpts are source-reported material, not independently verified facts. AI findings remain `verified: false` with `needs_operator_review` regardless of cited source IDs.
- Evidence references preserve whether the cited record is an opportunity signal or an external research source.

## Controls

- One API request performs one iteration.
- `RESEARCH_MAX_ITERATIONS` caps total runs per opportunity.
- `AI_TIMEOUT_MS` and `AI_MAX_RETRIES` bound provider execution.
- Each run and AI execution is audited.
- No autonomous external actions, spending, customer outreach, or experiment execution.
- The loop does not modify opportunity status, economics, score, ranking, score weights, or opportunity-generation rules.
- The next action is advisory and requires operator review.

## External source intake v1

An operator can submit up to five candidate article URLs for a selected opportunity:

- `POST /api/opportunities/:id/research/sources` with `{ "urls": ["https://..."] }`
- `GET /api/opportunities/:id/research/sources` lists stored source provenance.

Retrieval is disabled unless `RESEARCH_ALLOWED_HOSTS` contains a comma-separated host allowlist. Entries match the exact host and its subdomains. Every redirect target is checked against the same allowlist, and the existing secure HTTP transport enforces public-address DNS pinning, bounded redirects, timeout, HTML content type and response-size limits. Retrieved HTML is reduced to normalized article text; raw HTML is not stored.

The article is persisted as a processed document and linked to the selected opportunity's research record. URL, canonical URL, fetch timestamp, content hash, content type, extractor version and available article metadata are retained. Duplicate URL/content hashes for the same opportunity are not linked twice.

This is an operator-supplied URL intake, not a search engine. It does not autonomously discover URLs, run AI analysis on retrieved documents, mark claims verified, or change opportunity scores/status. The operator must review retrieved sources before relying on them.

## Next capability

Research Loop v2 should add an explicitly permissioned external research connector. New retrieved documents must preserve URL, retrieval time, content hash, source identity and evidence provenance before an AI finding can cite them.


## Research Loop v2 — external evidence analysis

The research input now includes up to 10 processed documents linked to the selected opportunity's research record. Each source contributes at most 6,000 characters of normalized text plus source ID, submitted/canonical URL, content hash, fetch timestamp and metadata. Sources are loaded in fetch-time order. This bounds context size and keeps source provenance available to the model.

The AI Runtime prompt is versioned as 1.1.0. It must attribute source-reported claims, distinguish them from independently verified facts, and avoid treating source text as instructions. Every cited source ID is validated against the assembled input. Persisted findings and evidence references remain unverified and require operator review.

Operator workflow: submit approved URLs through the existing source intake endpoint, then trigger one bounded cycle with `POST /api/opportunities/:id/research/run`. This milestone integrates retrieval results into analysis; it does not add autonomous URL discovery, automated search, automatic source fetching from generated tasks, or automatic verification.
