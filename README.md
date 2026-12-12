# EventProof Live

**Which venue should an attendee trust when two event listings disagree?** EventProof shows the organizer what each source said, publishes the approved destination to a guest guide and calendar, then fetches both back to check what attendees actually receive.

**[Open the live desk](https://eventproof-desk-9059.vercel.app) · [See the published attendee guide](https://eventproof-desk-9059.vercel.app/guide/8b669445-200f-432a-99f4-ff026fa3e505) · [Watch the three-minute studio demo](https://eventproof-desk-9059.vercel.app/demo/)**

![Redesigned workspace showing the live demo control and the archived Bengaluru venue comparison](docs/media/workbench-live.webp)

## The Bengaluru case

The archived Merry Shipmas observations named **OJone** on the organizer page and **Zo House** on a second listing. By release testing, both live pages named OJone. The desk keeps the original wording and capture dates, so a reviewer can replay the historical disagreement and then see what a fresh check finds. [Organizer page](https://luma.com/t1bhjc0d) · [Compared listing](https://palaner.com/events/luma-a41a412588)

## Try it in 90 seconds

Select **Run 24-agent demo** on the opening screen. This authorizes a separate OJone practice publication. The workflow studio shows the independent branches, their actual tool calls, their input evidence and their results. Select a node to inspect an output or follow the resulting public guide in a second browser. The source desk remains available for organizers who bring their own event.

| Open the studio | What to try |
| --- | --- |
| [Agent directory](https://eventproof-desk-9059.vercel.app/#agent-directory) | Choose one of 24 roles, inspect its contract, run it and read its execution record. |
| [Workflow studio](https://eventproof-desk-9059.vercel.app/#workflow-studio) | Select a scenario, edit its steps and dependencies, or inspect a previous practice run. |
| [Assistant](https://eventproof-desk-9059.vercel.app/#assistant) | Ask which venue the sources name. Inspect the roles and evidence, or launch a practice audit from the conversation. |
| [Run analytics](https://eventproof-desk-9059.vercel.app/#run-analytics) | Inspect completed, failed and active runs and measured durations for this workspace on this browser. |

**To try the organizer approval yourself**, use the archived evidence desk.

| In the live desk | What to look for |
| --- | --- |
| Select **venue** in the archived case. | Read OJone and Zo House side by side, with an excerpt and observation date for each. |
| Choose **Prepare correction** and inspect the draft. | Check the destination and the two outputs that approval will update. |
| Choose **Approve and publish**. | Inspect the independently fetched guide and calendar values for this edition. |
| Choose **Show QR** or copy the attendee link. | Open it in a separate browser. A guest can get directions to OJone and download the calendar without signing in. |

For your own event, start with **Check my event**. An organizer can reopen the same browser later to compare new evidence with the previous audit. [Operator guide with screens](docs/OPERATOR_GUIDE.md) · [90-second finalist pitch](docs/SUBMISSION.md)

## System architecture

[![EventProof Live architecture with 24 illustrated specialists across evidence collection, interpretation, organizer approval, publication, and independent verification](docs/media/specialist-architecture.svg)](docs/media/specialist-architecture.svg)

Each numbered character represents one role in the application. In a typical venue correction, the approval coordinator (17) checks the draft revision, the publisher (18) saves the new edition, and the guide and calendar verifiers (19–20) read the public outputs back. [Explore all 24 roles and their tests](docs/ROLE_MATRIX.md).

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

A run ID connects the executed roles to their tools, timestamps, evidence and results. Local NLP and explicit rules keep the workflow usable without a paid model key. [Role-by-role contracts and scenario coverage](docs/ROLE_MATRIX.md) · [Studio orchestration diagram](docs/ARCHITECTURE.md#agent-studio-and-conversational-routing)

The live Assistant can use OpenAI to route a workspace question and stream the source-grounded answer. The workspace also supports a read-only Gmail connector and a signed WhatsApp Business webhook for published attendee instructions. The Integrations page reports the actual configuration. [Provider setup](docs/ASSISTANT_INTEGRATIONS.md) · [Artwork inventory](docs/STUDIO_ART.md)

## What was verified

| Release check | Recorded result |
| --- | --- |
| Regression and specialist checks | The suite passed **90/90 tests**, up from 73 at baseline. All 24 specialists ran individually in Chromium and together on the public deployment. [Current release checks](docs/STUDIO_RELEASE.md) |
| Guest experience | Public QR decoding, calendar download, updated editions, offline reopening and previously shared links passed. |
| Accessibility | Automated scans detected zero WCAG 2.0/2.1 A/AA violations across 13 tested screens. Organizer screens have items flagged for manual review. |
| Latency | Across 20 warm HTTPS reads per release, the same guest guide measured **139.63 ms p95** before and **231.39 ms p95** after the redesign. [Method and sample limits](docs/EVALUATION.md#public-compatibility-and-latency) |

On 12 publisher-labeled fields from six held-out event notices, both versions flagged four of six changes, missed two, raised zero false alarms and abstained five times. [Paired results and raw inputs](docs/EVALUATION.md)

Mobile checks used Chromium at phone width. A physical-phone scan and an unaided outside-organizer pilot remain open. [Studio feature-to-test matrix](docs/STUDIO_RELEASE.md#feature-to-test-matrix)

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
npm run typecheck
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

![EventProof project poster showing two listings leading to one approved arrival guide](docs/media/eventproof-poster.png)

**Track — Open Build.** The opening case comes from this community’s own event. A judge can inspect the two venue claims, approve a correction, and open the public result within the live finalist slot.

| For the reviewer | For the operator |
| --- | --- |
| [Submission copy and live finalist pitch](docs/SUBMISSION.md) | [Organizer quick start](docs/OPERATOR_GUIDE.md) |
| [Three-minute recording script](docs/THREE_MINUTE_SCRIPT.md) | [Attendee sharing and recovery](docs/ATTENDEE_GUIDE.md) |
| [Release handoff and outstanding checks](FINAL_DELIVERY_REPORT.md) | [Pilot measurements and publisher handoffs](docs/PILOT_OPERATIONS.md) |

[Feature-to-test matrix and release status](docs/STUDIO_RELEASE.md) · [Paired evaluation with false alarms, misses and abstentions](docs/EVALUATION.md) · [Narrated studio recording](https://eventproof-desk-9059.vercel.app/demo/)

The participant completes the event’s peer-feedback gate and submits the public links through the event portal.
