# EventProof

![EventProof project poster. Two listings lead to one verified arrival guide.](docs/media/eventproof-poster.png)

**[Open the live app](https://eventproof-desk-9059.vercel.app) · [Watch the 63-second walkthrough](https://eventproof-desk-9059.vercel.app/demo/) · [Read the test results](TESTING_REPORT.md)**

## 1. The problem at the venue door

A Bengaluru attendee sees OJone on an organizer’s page and Zo House on a second listing. Both pages name the same event. A wrong guess costs a trip across the city. The organizer also has a coordination problem. Changing one announcement leaves old calendars, screenshots and saved links in circulation.

EventProof makes that disagreement inspectable. The opening workspace preserves an **archived Merry Shipmas example**. Each card includes the observed wording, source type and capture date. During our live checks both current listings named OJone. Use **Run audit** to see what each publisher returns today. [Organizer listing](https://luma.com/t1bhjc0d) · [Compared listing](https://palaner.com/events/luma-a41a412588)

## 2. What the organizer ships

One approval produces two attendee-facing outputs. The **arrival guide** opens on a phone without registration and gives directions to someone who followed the old listing. The **calendar** carries a stable event UID and an edition sequence, so a later correction refers to the same event. EventProof then reads both public outputs back. The organizer can see if either fetch failed or contained an unexpected value.

**Try the archived case.** Open the desk, select **venue**, and read both quotes. Open **Agent review** and run the review on that evidence. Follow its recommendation, inspect the proposed event details, then choose **Approve and publish**. Open the arrival guide in another browser and download its calendar. The external listing retains its own status.

![Working organizer desk comparing the archived venue claims](docs/media/evidence-desk.png)

## 3. How the agents reach a decision

| Agent | Input and decision | Result you can inspect |
| --- | --- | --- |
| Source scout | Checks the two stored observations, their origin and whether a previous live read failed | Source type, usable claim count and read status for each side |
| Claim verifier | Compares normalized values for event identity, venue, room, date, start, doors and breakfast. A missing value or an unresolved time zone stays uncertain | Field-level conflicts and uncertainties, with both excerpts in the evidence desk |
| Review coordinator | Checks whether the official event, venue and date are usable, then decides whether to request better evidence, prepare a correction, or review an existing draft | A revision-bound recommendation and a button for the organizer’s next action |

**Agent review** uses the evidence already in the workspace. **Run audit** fetches fresh data from supported publishers. This distinction makes the archived case reproducible while giving the organizer control over refreshes. The agents use local NLP and explicit decision rules. Publication always requires a separate organizer approval.

![A live review shows both sources, the venue conflict and the coordinator’s recommendation](docs/media/agent-review.png)

## 4. Architecture and trust boundaries

```mermaid
flowchart LR
  A[Publisher JSON-LD] --> E[Evidence store]
  B[Pasted source] --> E
  C[Browser poster OCR] --> B
  E --> R[Scout and verifier]
  R --> D[Coordinator decision]
  D --> H[Organizer approval]
  H --> P[Versioned publication]
  P --> G[Public guide]
  P --> I[iCalendar]
  G --> V[Independent readback]
  I --> V
```

React and Vite serve the desk. Node.js uses WinkNLP for entity extraction, chrono-node for dates and explicit rules for claim equivalence. Tesseract runs in the browser when someone selects a poster. Private Vercel Blob stores one versioned document per workspace in production. SQLite provides the local equivalent.

The browser holds a random editor capability. Storage retains its digest. The public API returns published facts and edition metadata. A revision check rejects stale drafts, and a conditional storage write resolves competing edits. Repeating a successful approval preserves its edition. Live imports accept allowlisted HTTPS event URLs and apply time and size limits. [System architecture](docs/ARCHITECTURE.md) · [Implementation](server/workflow.js)

## 5. Why it fits Merry Shipmas Open Build

The opening case comes from this community’s event. A judge can use the project from a public link, exercise an actual decision and open the attendee result from a separate device. The workflow gives a short live demo a visible before and after. The submission uses **Open Build**. Its agents run without paid model credentials or a sponsor-specific SDK.

| Evaluation question | How to verify it |
| --- | --- |
| Does the problem matter? | Compare the archived venue names, then open the attendee directions that resolve the discrepancy. |
| Is there technical depth? | Change the reference after drafting. Attempt approval and observe the stale-proposal guard. Prepare a fresh draft and verify both outputs. |
| Is there a working product? | Try the public desk and guide in separate sessions. Import current listings or supply your own text and poster. |
| Can a reviewer check performance and implementation quality? | Read the measured samples, inspect the code for the relevant decision, and rerun the same tests. |

These are product demonstrations and testable claims. Competition ranking and official judging weights are determined by the organizers.

## 6. Performance and verification

On the agent-review release, extracting and comparing both archived texts took **0.90 ms at p95** across 500 warm local operations. Reading a published guide over HTTPS, including private storage, took **144 ms median** and **203 ms at p95** across twenty production requests in two release runs. Initial production testing also saw a request take 1.34 seconds. Provider fetches and first-use OCR have separate costs. [Measurements, test coverage and limitations](TESTING_REPORT.md)

The automated suites exercise concurrent writes, approval replay, malformed or ambiguous input, publisher failure, both public outputs, mobile navigation, OCR and video playback. Agent tests cover unavailable sources, missing required facts and stale recommendations. Inspect the [unit and integration tests](tests/) or repeat the commands below.

## 7. Run it and reproduce the checks

Use Node.js 24. The local app starts on port 4173, creates its own SQLite database, and needs no API key.

```sh
npm ci
npm run dev
```

In another terminal:

```sh
npm test
npm run build
npm run bench
python -m pip install -r tests/requirements.txt
python -m playwright install chromium
python tests/api_smoke.py http://127.0.0.1:4173
python tests/browser_smoke.py http://127.0.0.1:4173
python tests/provider_smoke.py http://127.0.0.1:4173
```

Set `EVENTPROOF_DATA` to change the local data directory, or `PORT` to change the port. A production deployment requires a private Vercel Blob store with its server-side token. [Environment example](.env.example)

## 8. Submission package and limits

- **Product and recording.** [Public application](https://eventproof-desk-9059.vercel.app) · [Narrated demonstration with English subtitles](https://eventproof-desk-9059.vercel.app/demo/) · [Download MP4](https://eventproof-desk-9059.vercel.app/media/eventproof-demo.mp4)
- **Implementation record.** [Execution plan](PROJECT_EXECUTION_PLAN.md) · [Ten phase prompts](execution_prompts/) · [Requirements](REQUIREMENTS.md) · [Release report](FINAL_DELIVERY_REPORT.md)
- **Operating limits.** The organizer designates the reference. OCR supports English. Live imports depend on readable structured data from Luma or Palaner. Editing access stays with the browser that created the workspace. External publishers must apply changes to their own listings. Unzoned start times appear as all-day calendar entries.
- **Event handoff.** The [submission copy and 90-second live walkthrough](docs/SUBMISSION.md) cover the track, pitch, live demo and links. The participant completes the event’s peer-feedback gate and submits through the platform.
