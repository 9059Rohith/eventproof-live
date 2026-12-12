# EventProof

An organizer approves one correction. Attendees get a shareable arrival guide and a calendar that agree. EventProof shows exactly which source line supported each decision.

**[Open the live app](https://eventproof-desk-9059.vercel.app) Â· [Watch the narrated demo](https://eventproof-desk-9059.vercel.app/demo/) Â· [Read the test report](TESTING_REPORT.md)**

![Desktop evidence desk showing both archived venue claims](docs/media/evidence-desk.png)

## Try it in one minute

1. Open the live desk. It creates a private editing workspace without registration. The sample compares two archived Merry Shipmas venue observations from Bengaluru.
2. Select **venue**, inspect both excerpts, and click **Prepare correction**. Review the organizer's details and **Approve and publish**.
3. Scroll to **Independent readback**. Both attendee outputs are fetched separately. Open the arrival guide in another browser or download the calendar.
4. Click **Run audit** to see what the publishers say now. The sample captures an earlier disagreement. Current provider pages can agree or be temporarily unavailable.

For your own event, select **Sources** and replace both inputs. Paste labeled lines, import public Luma or Palaner event URLs, or read an English poster on-device. Review recognized text before saving. Only share the attendee guide URL. The device that created the workspace retains editing access.

## How it works

| Component | Responsibility |
| --- | --- |
| Source reader | Reads supported Event JSON-LD, pasted statements or reviewed OCR text. Stores the source, observation time and exact excerpts. |
| Verifier | Extracts seven fields using labeled text, a local English NLP model and date/time normalization. Handles ambiguous values, different event identities and organizer-confirmed venue aliases. |
| Coordinator | Drafts the organizer's proposed correction. Uses revision checks and conditional writes to reject stale approvals and concurrent edits. |
| Publisher | Produces a public guide and a calendar with a stable event UID and a sequence number per edition. |
| Output verifier | Reads the separate guide and calendar URLs, matching the expected edition, event, location and calendar start. Tracks external listing status separately. |

React and Vite serve the interface. Node.js runs the API. SQLite provides local persistence, and a private Vercel Blob store backs production. WinkNLP and chrono-node run in-process. Tesseract and its English model load when a poster is selected. No paid model key is required. [Architecture](docs/ARCHITECTURE.md)

## Run

Use Node.js 24 and npm. From a fresh clone:

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4173. Local data persists in `.state/`. Set `EVENTPROOF_DATA` to choose another directory and `PORT` to change the HTTP port. For a Vercel deployment, attach a **private** Blob store and provide its scoped `BLOB_READ_WRITE_TOKEN` as a server environment variable. The production API rejects an unconfigured store. Configuration is described in [.env.example](.env.example).

## Verify

```sh
npm test
npm run bench
npm run build
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/api_smoke.py http://127.0.0.1:4173
python tests/browser_smoke.py http://127.0.0.1:4173
```

The two Python scripts create private test workspaces. They also accept the public application URL. The benchmark measures warm computation separately from HTTP and storage. [Measured results](TESTING_REPORT.md)

## Scope and next steps

The organizer designates the reference source. Uncertain or incomplete evidence needs review. Live imports require supported publishers with readable structured event data. The calendar uses an all-day entry when only a date or unzoned time is available. The system publishes organizer-controlled outputs. Third-party listings still require their publisher to edit them. Browser-local editing access currently has no account recovery.

A next release could support authenticated publisher updates and organizer account recovery. The prototype fits the **Open Build** track.

[Execution plan](PROJECT_EXECUTION_PLAN.md) Â· [Ten phase prompts](execution_prompts/) Â· [Requirements](REQUIREMENTS.md) Â· [Risk register](RISK_REGISTER.md) Â· [Roadmap](IMPLEMENTATION_ROADMAP.md) Â· [Delivery checklist](TASK_CHECKLIST.md) Â· [Demo plan](DEMO_VIDEO_PLAN.md) Â· [Release report](FINAL_DELIVERY_REPORT.md)

