# EventProof Live

**Which venue should an attendee trust when two event listings disagree?** EventProof shows the organizer what each source said, publishes the approved destination to a guest guide and calendar, then fetches both back to check what attendees actually receive.

**[Open the live desk](https://eventproof-desk-9059.vercel.app) · [See the published attendee guide](https://eventproof-desk-9059.vercel.app/guide/8b669445-200f-432a-99f4-ff026fa3e505) · [Watch the original 63-second walkthrough](https://eventproof-desk-9059.vercel.app/demo/)**

![EventProof project poster showing two listings leading to one approved arrival guide](docs/media/eventproof-poster.png)

## The Bengaluru case

The archived Merry Shipmas observations named **OJone** on the organizer page and **Zo House** on a second listing. By release testing, both live pages named OJone. The desk keeps the original wording and capture dates, so a reviewer can replay the historical disagreement and then see what a fresh check finds. [Organizer page](https://luma.com/t1bhjc0d) · [Compared listing](https://palaner.com/events/luma-a41a412588)

## Try it in 90 seconds

| In the live desk | What to look for |
| --- | --- |
| Select **venue** in the archived case. | Read OJone and Zo House side by side, with an excerpt and observation date for each. |
| Choose **Prepare correction** and inspect the draft. | Check the destination and the two outputs that approval will update. |
| Choose **Approve and publish**. | Inspect the independently fetched guide and calendar values for this edition. |
| Choose **Show QR** or copy the attendee link. | Open it in a separate browser. A guest can get directions to OJone and download the calendar without signing in. |

For your own event, start with **Check my event**. An organizer can reopen the same browser later to compare new evidence with the previous audit. [Operator guide with screens](docs/OPERATOR_GUIDE.md) · [90-second finalist pitch](docs/SUBMISSION.md)

## System architecture

![System diagram showing the supported inputs, private observations and audit, human approval, public guide and calendar, and independent verification](docs/media/system-architecture.svg)

React and Vite serve the organizer desk and attendee guide. The Node.js API compares evidence and checks approval against the workspace revision. Private Vercel Blob stores production records. The event-wide guide and each published workshop have stable public identities. [Full architecture and publication sequence](docs/ARCHITECTURE.md) · [Source-to-module map](docs/ARCHITECTURE.md#implementation-map)

## Evidence the organizer can bring

| Source | What survives the audit |
| --- | --- |
| **Luma or Palaner listing** | Publisher field path, quoted value, observation time and redirect destination. A failed reread retains the last successful observation. |
| **Pasted announcement** | Original wording for claims such as a changed entrance. An excerpt missing the event name can trigger a focused identity question. |
| **English poster** | Reviewed OCR transcript, low-confidence lines and an image digest. Tesseract runs in the browser. |
| **Sessionize All JSON** | Stable session and room IDs, titles and timestamps. The organizer confirms which event the schedule belongs to before publishing a workshop. |

In the production schedule check, the importer read **603 sessions in 37 rooms**. The reviewer selected one registration session, approved its provider room and opened its own public guide. [Workshop scope diagram and acceptance evidence](docs/SESSION_SCHEDULE.md)

## How the 24 roles make a decision

| Stage | What the organizer or attendee can inspect |
| --- | --- |
| **Collect evidence · 01–06** | Source type, original excerpt, observation time and provider identity. Schedule and poster roles run when those inputs are supplied. |
| **Interpret claims · 07–12** | Event and session identity, destination, activity-specific times, evidence support and freshness. |
| **Decide and publish · 13–18** | Disputed fields, affected outputs, priority, proposed change and the organizer’s revision-bound approval. |
| **Verify and follow up · 19–24** | Actual public guide and calendar reads, external listing status, publisher handoff, attendee recovery and opt-in pilot records. |

A run ID connects the executed roles to their tools, timestamps, evidence and results. Local NLP and explicit rules keep the workflow usable without a paid model key. [Role-by-role contracts and scenario coverage](docs/ROLE_MATRIX.md)

## What was verified

| Release check | Recorded result |
| --- | --- |
| Regression and specialist checks | **73/73 tests** passed. **24/24 specialist roles** passed their individual checks. |
| Guest experience | Public QR decoding, calendar download, updated editions, offline reopening and previously shared links passed. |
| Accessibility | Automated scans found zero WCAG 2.0/2.1 A/AA violations across eight tested screens. |
| Latency | **199.1 ms p95** across 20 HTTPS reads of one public guide. Extracting and comparing the archived text pair took **2.28 ms p95** over 500 warm local runs. |

Mobile checks used Chromium at phone width. A physical-phone scan and an unaided outside-organizer pilot remain open. [Test methods, measurements and limits](TESTING_REPORT.md)

## Run locally

Use Node.js 24. Start the desk at `http://127.0.0.1:4173` with local SQLite storage.

```sh
npm ci
npm run dev
```

In a second terminal, run the regressions, the sequential specialist checks and the production build.

```sh
npm test
npm run test:roles
npm run build
```

For browser acceptance, install the Python requirements and Chromium. The fixture-based suites run against the local server. [Browser commands](TESTING_REPORT.md#reproduce-the-checks) · [Environment settings](.env.example)

```sh
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/api_smoke.py http://127.0.0.1:4173
python tests/browser_smoke.py http://127.0.0.1:4173
```

## Merry Shipmas submission

**Track — Open Build.** The opening case comes from this community’s own event. A judge can inspect the two venue claims, approve a correction, and open the public result within the live finalist slot.

| For the reviewer | For the operator |
| --- | --- |
| [Submission copy and live finalist pitch](docs/SUBMISSION.md) | [Organizer quick start](docs/OPERATOR_GUIDE.md) |
| [Three-minute recording script](docs/THREE_MINUTE_SCRIPT.md) | [Attendee sharing and recovery](docs/ATTENDEE_GUIDE.md) |
| [Release handoff and outstanding checks](FINAL_DELIVERY_REPORT.md) | [Pilot measurements and publisher handoffs](docs/PILOT_OPERATIONS.md) |

The participant completes the event’s peer-feedback gate and submits the public links through the event portal.
