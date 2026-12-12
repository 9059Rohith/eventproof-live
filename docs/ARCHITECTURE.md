# EventProof architecture

## One workspace, two audiences

An organizer can open the public landing page and immediately create an isolated workspace. The client generates no account or shared password. The server issues a 32-byte random editing capability and stores its SHA-256 digest. The browser retains the capability locally. Organizer API routes check it before exposing evidence or applying a change. The attendee guide and calendar expose the approved edition through separate read-only projections. Clearing browser storage removes local editor access.

## Evidence and provenance

The source reader ingests public event metadata from supported Luma and Palaner pages, reviewed poster OCR, and pasted announcements. URL imports use an explicit HTTPS host allowlist, validate each redirect and cap response bytes and elapsed time. Poster recognition runs in the browser. The organizer can correct its transcription before saving. The evidence record retains the original excerpt, observation date, source kind and available URL.

The extractor distinguishes event identity, venue, campus, building, entrance, room, address, coordinates, date, start, doors and breakfast. It normalizes date and clock values for comparison, retains the words used by each source for inspection, and marks conflicting or incomplete observations for review. The verifier checks event identity before comparing venue or room. A scoped venue alias requires an unresolved venue conflict between comparable events. Current external pages can differ from a historical snapshot.

## Event audit and saved observations

A paired intake reads the designated inputs and records one revision after both succeed. Each audit stores a unique run ID, immutable observation references and the results of the roles that actually ran. Audits retain the observed values, deltas from the previous run, failure times, questions, and output impact. The private evidence archive holds observations referenced by retained audits or a current proposal or publication. Legacy observations without IDs receive stable derived identifiers. A provider redirect retains its submitted URL and final observed URL. [Audit implementation](../server/audits.js) · [Role contracts](ROLE_MATRIX.md)

## Read-only agent review

An authenticated `POST /api/cases/{id}/review` takes the organizer's current revision. A stale revision receives HTTP 409. On success the following components run synchronously within the API function. There are no inter-agent network calls.

| Component | Reads | Returns |
| --- | --- | --- |
| Source scout | Reference and compared observation, extracted claims, last read error | Source role and kind, time of observation, usable-claim count and status |
| Claim verifier | Normalized claims, identity and confirmed aliases | Field, decision and reason for each comparable or uncertain claim |
| Review coordinator | Official facts, draft revision, last publication and verifier findings | One next action and a plain-language explanation |

The coordinator directs the organizer to sources if required official evidence is missing or unavailable. A current proposal can be inspected. A stale proposal must be rebuilt. Published facts that still match the reference can be checked again. In other cases the coordinator offers to prepare a correction. The same readiness rule guards the actual draft endpoint. Running the review adds no database write, creates no draft and publishes nothing. [Decision implementation](../server/agents.js) · [Contract tests](../tests/agents.test.js)

## Publish and verify

A prepared correction is bound to the workspace revision. Approval compares the submitted revision and proposal ID, then writes the next publication atomically. Locally, SQLite checks the revision during update. In production, private Blob writes check the ETag of the stored representation. A concurrent writer receives HTTP 409. An approval replay with the same publication ID returns the existing edition.

The viewer fetches the published JSON guide and iCalendar separately and in parallel. It checks the guide edition and facts, and checks the calendar UID, sequence, start, summary and location. A failure in one output leaves the other check visible. The external listing has its own observed status. EventProof can generate directions and a new attendee calendar, while external corrections remain the publisher’s responsibility.

## Session, attendee and pilot boundaries

A Sessionize import stores the schedule and provider IDs privately. Organizer-confirmed sessions receive separate revision-bound drafts and stable public identities. A fresh browser can open a published session directly. A service worker caches only the public shell. Attendee recovery uses the saved approved guide and shows the last confirmed time when offline. A new edition identifies changed fields. [Session scope](SESSION_SCHEDULE.md) · [Attendee readback](ATTENDEE_GUIDE.md)

A separate operations ledger records deliberate, consented attendee interactions for an explicitly enrolled real event. Reports isolate practice, organizer visits and automated checks. Independent public readback stores field-level receipts. Summary sharing publishes a limited projection and can be revoked. Publisher handoff preparation, reported contact and verification have separate records. [Operations and deduplication methodology](PILOT_OPERATIONS.md)

## Deployment and operating limits

Static assets are served by Vercel. The API function and private Blob store are configured in Mumbai. All organizer and public API responses specify no-store so a stale client cache cannot masquerade as a fresh verification. The source and history are bounded per workspace. The mutation rate limiter runs per function instance. There is no cross-device editor recovery or distributed request quota in this release. [Configuration](../vercel.json) · [HTTP and race tests](../tests/api_smoke.py)
