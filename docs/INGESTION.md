# Ingestion and Document Processing

## RSS / Atom collection

Automatic collection is opt-in when registering a feed by setting pollingIntervalSeconds (minimum 300 seconds; UI presets are 900, 3600, 21600, and 86400). Only enabled RSS/Atom sources with a non-null interval are scheduled. The API checks for due sources every 30 seconds and claims at most five per tick. PostgreSQL row locks with SKIP LOCKED prevent multiple API instances from claiming the same source.

Each run is stored in ingestion_runs; metadata includes trigger: manual or scheduled. Recent history is available through GET /api/sources/:id/runs?limit=20 (maximum 50). On success, the next poll follows the configured interval. On failure, retries use capped exponential backoff: 5, 10, 20, 40, then 60 minutes. A successful run resets the failure counter. Existing URL/content-hash uniqueness keeps repeated polls idempotent.

The operator registers a source and manually triggers collection with:

`POST /api/sources/:id/ingest`

The current ingestion service:
1. Fetches and parses an RSS 2.0 or Atom feed.
2. Normalizes item title, URL, text, publication time, and feed metadata.
3. Creates an ingestion-run record.
4. Persists feed entries as documents.
5. Deduplicates by source + canonical URL and source + content hash.
6. Finishes the run with counts or a bounded error summary.

Current feed limits:
- HTTP and HTTPS only.
- DNS addresses are checked against private/reserved ranges before requests.
- Maximum 3 redirects.
- 8-second fetch timeout.
- 1 MB response limit, enforced while streaming.
- Maximum 50 entries per feed.
- Feed entries are treated as untrusted data.

## Article fetch and extraction connectors

The connector package also provides article fetching and Readability-based extraction. These are primitives and are not yet wired into the RSS ingestion service.

Article-fetch limits:
- HTTP and HTTPS only; credentials in URLs are rejected.
- Redirects are validated and bounded (4 redirects).
- 8-second timeout.
- Maximum 1 MB HTML response.
- HTML/XHTML content types only.

Extraction:
- Readability is used to identify the main article body.
- Text is normalized and capped at 100,000 characters.
- Title, canonical URL, byline, excerpt, site name, publication time, language, content hash, extractor version, and extraction method are returned when available.
- Raw HTML is not persisted by this extractor.

## External research source intake

The operator can submit up to five article URLs to `POST /api/opportunities/:id/research/sources`. Retrieval requires `RESEARCH_ALLOWED_HOSTS`, a comma-separated list of approved domains. A domain entry also permits its subdomains. Redirect destinations are checked against the same allowlist.

Successful retrieval uses the secure HTTP transport, validates public DNS addresses and pins the selected address for the request. HTML is extracted to normalized article text and stored as a processed document. A provenance record links the document to the opportunity's research record and stores submitted URL, canonical URL, fetch timestamp, content hash and extraction metadata. Duplicate URL/content hashes for the same opportunity are not linked twice.

This endpoint accepts URLs supplied by an operator; it does not discover sources through web search. It does not treat retrieved text as verified evidence or automatically update opportunity assessments.

## Security limitations

The shared secure HTTP transport validates all DNS answers and pins the selected public address for each request; redirects are handled manually and revalidated. This reduces DNS-rebinding/TOCTOU exposure. Network-level egress controls, authentication and rate limiting are still required before exposing fetch endpoints publicly.

The ingestion API has no authentication or rate limiting. CORS is not an access-control mechanism; deployment must remain local/private until authentication and outbound network controls are added.

## Manual URL and document intake

The operator can add a single web page with `POST /api/ingestion/url` using `{ "name": "...", "url": "https://..." }`. The URL is validated before registration (HTTP/HTTPS only, no credentials, public DNS addresses only). A pending document is inserted into the same `documents` table and then processed by the existing `POST /api/documents/process` worker, which uses the shared secure fetcher and Readability extractor. Redirects and destination DNS addresses are revalidated during fetch.

The operator can upload UTF-8 plain-text or Markdown documents through `POST /api/ingestion/upload` using `{ "name": "...", "fileName": "notes.md", "mimeType": "text/markdown", "content": "..." }`. The API accepts `.txt`, `.md`, and `.markdown` only, with a 100,000-character content limit. Text is newline-normalized, SHA-256 hashed, and stored as a processed document with upload provenance. HTML, PDF, office, archive, and binary parsing are not supported.

URL records deduplicate by source and canonical URL. Upload sources use a content-hash locator and documents deduplicate by source + content hash. Repeated submissions return the existing document ID and a duplicate flag. Uploaded text is immediately available to downstream document consumers; URL documents become available after document processing succeeds.

Processed manual documents can be attached to an opportunity's research record with `POST /api/opportunities/:id/research/documents` and `{ "documentId": "<uuid>" }`. Only processed documents with a content hash can be linked. The Research Loop then includes the linked document as an evidence source in its next Context Package. Linking does not verify the document's claims or change opportunity scores/status.

The operator-facing UI provides both forms and triggers signal extraction after intake. The endpoint remains unauthenticated like the rest of the API; keep the service local/private until authentication and network egress controls are deployed.


Processed manual documents can be attached to an opportunity's research record with `POST /api/opportunities/:id/research/documents` and `{ "documentId": "<uuid>" }`. Only processed documents with a content hash can be linked. The Research Loop then includes the linked document as an evidence source in its next Context Package. The document remains unverified; linking does not accept its claims or change opportunity scores/status.
