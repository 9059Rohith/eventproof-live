# EventProof Live

![EventProof poster showing two conflicting event listings and one approved arrival guide](docs/media/eventproof-poster.png)

**[Open the live app](https://eventproof-desk-9059.vercel.app) · [GitHub](https://github.com/9059Rohith/eventproof-live) · [Watch the original 63-second demo](https://eventproof-desk-9059.vercel.app/demo/) · [Release checks](TESTING_REPORT.md)**

## 1. Which venue should an attendee travel to?

Two archived Merry Shipmas Bengaluru observations named different venues, OJone and Zo House. By release testing, both public pages named OJone. An attendee holding the older listing still needs directions. The organizer needs to see when each claim was observed, decide what to publish and check what attendees actually receive. EventProof keeps historical evidence and lets the organizer compare it with a fresh read. [Organizer page](https://luma.com/t1bhjc0d) · [Compared listing](https://palaner.com/events/luma-a41a412588)

## 2. Try the organizer and attendee workflows

Open the app without signing in. The desk starts with the dated, archived Bengaluru case. Select **venue** and inspect both excerpts. Choose **Prepare correction**, inspect the affected fields, then **Approve and publish**. Read back the guide and calendar. Open the attendee link in a separate browser or display its QR. The guide leads with the approved destination, with directions, calendar and help for someone who followed an old listing. An attendee who loaded the guide online can reopen it offline and see its last confirmation.

To check your own event, select **Check my event**, provide your organizer reference and the listing or announcement attendees use, then run the comparison. Review uncertainty and the highest-priority issue before drafting. Reopen the same browser later and run another audit to see what changed. [Operator quick start](docs/OPERATOR_GUIDE.md) · [Attendee guide](docs/ATTENDEE_GUIDE.md)

![Organizer desk showing the original Bengaluru venue claims](docs/media/evidence-desk.png)

## 3. Supported evidence and correction scope

| Input | What EventProof can establish |
| --- | --- |
| Public Luma and Palaner event pages | A bounded read of publisher event metadata with its original field path, value and observation time. A failed refresh preserves the last successful read. |
| Pasted organizer announcements | Field claims with original excerpts. An incomplete event name, ambiguous entrance or missing time zone triggers review. |
| English poster images | Browser OCR, reviewable low-confidence lines, the original transcript and an image digest. Organizer edits remain distinguishable from the transcription. |
| Sessionize public All JSON schedule | Session and room IDs, titles and available times. The organizer confirms the event association, resolves ambiguous sessions and supplies an offset when needed. |

The session editor can publish one workshop under its own stable public link and calendar UID. Its edition can change independently of neighboring workshops. The real schedule acceptance case used 603 sessions and 37 rooms. The isolation regression compares an unrelated guide and calendar before and after a room change. [Session integration and replay](docs/SESSION_SCHEDULE.md)

## 4. How the 24 specialist roles work

The roles form a tool-driven workflow. They inspect sources, resolve event and session identity, distinguish doors from session start, rank discrepancies, prepare corrections and check actual outputs. Each audit receives a run ID. Its trace identifies the roles that actually ran, their tool, evidence references, timestamps and results. Poster and schedule roles run when the appropriate material is supplied. The organizer chooses the reference and approves publication. The workflow uses local NLP, structured parsing and explicit rules, so it operates without an API key.

A read-only review can inspect saved observations immediately. A user-triggered audit can refresh remote sources. The organizer can inspect older observations, draft a publisher handoff, and distinguish reported contact from a later observed correction. [All 24 roles and scenario coverage](docs/ROLE_MATRIX.md) · [Pilot and publisher operations](docs/PILOT_OPERATIONS.md)

## 5. Architecture, privacy and reliability

```mermaid
flowchart LR
  Sources[Publisher pages, schedules, text and reviewed OCR] --> Store[Private observations]
  Store --> Audit[Identity, comparison and audit trace]
  Audit --> Draft[Revision-bound correction]
  Draft --> Approval[Organizer approval]
  Approval --> Guide[Public guide]
  Approval --> ICS[Public calendar]
  Guide --> Readback[Independent output reads]
  ICS --> Readback
  Readback --> Receipt[Expected and observed values]
```

React and Vite serve the desk. Node.js uses WinkNLP and chrono-node for extraction, with browser-side Tesseract for optional OCR. SQLite backs local workspaces and private Vercel Blob backs the deployment. A random editor capability protects organizer routes. Conditional writes reject concurrent conflicting edits. Repeated approval preserves the edition. The public guide exposes approved facts. A separate opt-in audit summary can be revoked. Production inputs use bounded reads and allowlisted providers. [Architecture](docs/ARCHITECTURE.md) · [Public and private API implementation](server/api.js)

## 6. Performance and test evidence

The release benchmark measured **0.54 ms median and 2.28 ms p95** for extracting and comparing the two archived source texts over 500 warm local runs. Comparing stored claims took **0.008 ms p95**. These measurements cover local compute. Live publisher reads, public delivery and first-use OCR have separate latency. Browser acceptance also checks the actual public outputs, QR contents, offline recovery and accessibility. See the release report for results and the remaining physical-device and organizer checks. [Testing report](TESTING_REPORT.md)

## 7. Run it and repeat the checks

Use Node.js 24. The local server defaults to port 4173. The Python browser checks require Chromium. The fixture-based API and browser regressions use a local instance.

```sh
npm ci
npm test
npm run test:roles
npm run build
npm run bench
npm run dev
```

Then, in a second terminal, run the browser and HTTP checks. The real-source acceptance depends on upstream availability and reports what the providers return at test time.

```sh
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/api_smoke.py http://127.0.0.1:4173
python tests/browser_smoke.py http://127.0.0.1:4173
python tests/real_event_acceptance.py http://127.0.0.1:4173
```

Set `EVENTPROOF_DATA` to change local storage. Production deployments require a private Vercel Blob token on the server. [Environment example](.env.example) · [Acceptance scripts](tests/)

## 8. Merry Shipmas submission

**Choose Open Build.** The project addresses a documented discrepancy from this event and gives a reviewer a complete action to try in 90 seconds. The reviewer can inspect the evidence, approve one correction and open the resulting public guide from a second browser. Technical claims can be checked against dated observations, independent output reads and reproducible tests. Practice demonstrations are excluded from customer counts.

| Material | Link |
| --- | --- |
| Product and implementation | [Public app](https://eventproof-desk-9059.vercel.app) · [GitHub repository](https://github.com/9059Rohith/eventproof-live) |
| Portal copy and finalist cut | [Submission text and 90-second live pitch](docs/SUBMISSION.md) |
| Recording material | [Three-minute recording script for this release](docs/THREE_MINUTE_SCRIPT.md) · [Original short recording](https://eventproof-desk-9059.vercel.app/demo/) |
| Verification | [Release report](FINAL_DELIVERY_REPORT.md) · [Tests, measurements and open checks](TESTING_REPORT.md) |

The participant completes the event’s peer-feedback gate and submits the public links through the event portal. Independent organizer use and a physical-phone scan are tracked separately from automated acceptance.
