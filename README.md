# EventProof Live

**Which venue should an attendee trust when two event listings disagree?** EventProof shows the organizer what each source said, publishes the approved destination to a guest guide and calendar, then fetches both back to check what attendees actually receive.

**[Open the live desk](https://eventproof-desk-9059.vercel.app) · [See the published attendee guide](https://eventproof-desk-9059.vercel.app/guide/8b669445-200f-432a-99f4-ff026fa3e505) · [Watch the three-minute studio demo](https://eventproof-desk-9059.vercel.app/demo/)**

![Redesigned workspace showing the live demo control and the archived Bengaluru venue comparison](docs/media/workbench-live.webp)

[Explore six public amendments field by field](https://eventproof-desk-9059.vercel.app/evaluation/). Each result is generated from the release comparison engine and displayed beside the source and publisher label.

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

## Once you reach the venue

Open the guest guide and look for **Already at the venue?** It lists organizer instructions and published session rooms. The Assistant can answer a hall question or turn an organizer’s message into an announcement for review. The organizer can publish the instructions on the guide and prepare participant alerts by email, SMS or WhatsApp. [On-site directions, delivery options and sender setup](docs/ATTENDEE_ALERTS.md)

## System architecture

[![Flow diagram from three input channels through evidence checks, organizer decisions, approval and publication to separate readbacks and external follow-up](docs/media/architecture-flow.svg)](docs/media/architecture-flow.svg)

Follow the solid arrows to trace a correction from its sources to an attendee’s phone. The amber branches show where a missing fact or stale approval returns to the organizer. The external publisher has its own path: the organizer can hand off a correction, then check what the publisher actually serves.

### What runs in parallel

This is the default **Run 24-agent demo** dependency graph. The organizer authorizes the practice publication at launch. Six stages can start immediately. Only the archived venue audit feeds the venue draft; the KubeCon schedule, poster and briefing exercise separate inputs. A node can return multiple specialist receipts.

```mermaid
flowchart TD
    start(["Organizer starts an isolated practice run"])
    start --> audit["Compare archived venue claims<br/>01–03, 07, 09–15"]
    start --> poster["Read poster with OCR · 05"]
    start --> announcement["Inspect organizer briefing · 06"]
    start --> schedule["Import published schedule · 04"]
    start --> external["Recheck live listings · 21"]
    start --> report["Read practice ledger · 24"]
    schedule --> resolve["Resolve one session · 08"]
    audit --> draft["Prepare venue correction · 16"]
    draft --> publish["Approve and publish practice edition · 17–18"]
    publish --> verify["Verify guide and calendar · 19–20"]
    publish --> handoff["Prepare publisher handoff · 22"]
    publish --> recover["Open attendee destination · 23"]
    classDef entry fill:#103c3b,color:#fff,stroke:#103c3b
    classDef approval fill:#fff2de,color:#51361d,stroke:#ab7549
    class start entry
    class draft,publish approval
```

Every executed stage records its tool calls, evidence IDs and result in the browser’s run history. [Executable dependency graph](shared/studioPlan.js) · [All 24 named roles](docs/ROLE_MATRIX.md) · [Illustrated role directory](docs/media/specialist-architecture.svg)

<details>
<summary><strong>Runtime and storage flow</strong> — browser, private API, public endpoints and external publishers</summary>

```mermaid
flowchart LR
    org["Organizer browser<br/>React desk + local OCR"] -->|"Private editing capability"| api["Node.js API"]
    api -->|"Fetch allowed URLs"| pub["Luma · Palaner · Sessionize"]
    pub -->|"JSON-LD / schedule / fetch error"| api
    api -->|"Revision-checked write"| db[("Private Vercel Blob<br/>SQLite locally")]
    db -->|"Observations, proposals and editions"| api
    guest["Signed-out attendee"] -->|"QR or shared URL"| read["Public guide / session / ICS routes"]
    db -->|"Approved fields only"| read
    read -->|"Stable URL and edition"| guest
    api -->|"Independent GET requests"| read
    read -->|"Guide facts and calendar bytes"| api
    api -->|"Expected vs observed receipts"| db
    guest -->|"After successful online visit"| cache[("Device guide cache")]
    cache -->|"Offline: last confirmed edition"| guest
```

[API and storage boundaries](docs/ARCHITECTURE.md) · [Attendee offline behavior](docs/ATTENDEE_GUIDE.md)
</details>

<details>
<summary><strong>Session publishing and failure recovery</strong> — ambiguity, concurrent writes, replay and failed source reads</summary>

```mermaid
flowchart TD
    source["Read source or schedule"] --> readable{"Read successful?"}
    readable -->|"No"| last["Keep last good observation and record failure"]
    last -->|"Retry source"| source
    readable -->|"Yes"| scope{"Event or session clearly identified?"}
    scope -->|"Ambiguous"| ask["Organizer selects identity, session or room"]
    ask -->|"Re-evaluate evidence"| scope
    scope -->|"Event-wide"| event["Draft against event observations"]
    scope -->|"One workshop"| session["Draft against provider session ID and observed schedule"]
    event --> auth{"Authorized organizer approves?"}
    session --> auth
    auth -->|"Pending"| privateDraft["Draft stays private"]
    auth -->|"Approve"| replay{"Same accepted proposal?"}
    replay -->|"Yes"| previous["Return existing edition"]
    replay -->|"No"| revision{"Current revision, scope and evidence?"}
    revision -->|"Stale: 409"| refresh["Reload evidence and prepare a fresh draft"]
    refresh --> scope
    revision -->|"Current"| write["Conditional write to that scope"]
    write -->|"Concurrent write wins: 409"| refresh
    write -->|"Success"| edition["Advance only this edition; keep its URL and UID"]
    edition --> guide["Read back guide"]
    edition --> ics["Read back ICS"]
    guide --> g["Guide: verified / mismatch / unavailable"]
    ics --> c["Calendar: verified / mismatch / unavailable"]
```

[Approval and publication sequence](docs/ARCHITECTURE.md) · [Workshop publication rules](docs/SESSION_SCHEDULE.md)
</details>

<details>
<summary><strong>Studio execution controls</strong> — custom dependencies, pause, stop, blocked work and retry</summary>

```mermaid
flowchart TD
    select["Directory role, scenario or custom steps"] --> plan["Add required prerequisites"]
    plan --> valid{"Dependency graph acyclic?"}
    valid -->|"No"| edit["Reject cycle and edit dependencies"]
    edit --> plan
    valid -->|"Yes"| ready["Dispatch stages whose prerequisites completed"]
    ready --> running["Run independent stages concurrently"]
    running -->|"Success"| receipt["Store result, timing and role receipts"]
    receipt -->|"More stages ready"| ready
    receipt -->|"All settled"| history["Run history and analytics"]
    running -->|"Failed stage"| block["Block dependent stages; record failure"]
    block --> history
    history -->|"Retry failed or interrupted work"| retry["New practice case, rerun prerequisites"]
    retry --> plan
    ready -->|"Pause"| pause["Finish in-flight work; hold new dispatch"]
    pause -->|"Resume"| ready
    ready -->|"Stop"| stop["Cancel queued stages"]
    stop --> history
    running -->|"Page reload"| interrupted["Mark interrupted; API request may finish"]
    interrupted --> history
```

[Runner and retained history](docs/STUDIO_WORKFLOWS.md)
</details>

<details>
<summary><strong>Assistant and optional connector flows</strong> — local answers, hosted composition, Gmail and WhatsApp</summary>

```mermaid
flowchart TD
    q["Organizer question"] --> auth["Check organizer capability"]
    auth --> route{"What is requested?"}
    route -->|"Facts, receipts or pilot counts"| tools["Read scoped evidence and tool results"]
    tools --> local["Grounded local answer"]
    tools -->|"Opt-in and budget available"| model["OpenAI selects grounded passages"]
    model -->|"Success"| stream["Stream selected evidence"]
    model -->|"Provider failure or budget exhausted"| local
    route -->|"Practice run"| launch["Organizer launches isolated studio workflow"]
    route -->|"Gmail search"| mail["Authorized read-only Gmail query"]
    mail --> snippets["Return snippets privately; omit from chat history and hosted requests"]
    wa["Incoming WhatsApp message"] --> sig{"Valid signature and configured number?"}
    sig -->|"No"| reject["Reject or ignore delivery"]
    sig -->|"Yes"| dedup["Check message receipt and bound workspace"]
    dedup -->|"New eligible text"| facts["Read public approved edition"]
    facts --> reply["Reply with approved fact and stable guide URL"]
    dedup -->|"Already handled"| skip["Skip duplicate reply"]
```

[Connector configuration, permissions and fallback behavior](docs/ASSISTANT_INTEGRATIONS.md)
</details>

<details>
<summary><strong>Attendee, pilot reporting and public sharing</strong> — what qualifies as use and what can leave the workspace</summary>

```mermaid
flowchart LR
    open["Open guide or scan QR"] --> view["View approved event or select session"]
    view -->|"Online refresh"| diff["Show changes in a newer edition"]
    view -->|"I followed the old listing"| recovery["23 · Show confirmed arrival instructions"]
    view --> action["Open directions or download calendar"]
    action --> qualifies{"Enrolled event, consent and eligible intentional action?"}
    qualifies -->|"Yes"| ledger[("Deduplicated event action ledger")]
    qualifies -->|"No"| no["No qualifying action recorded"]
    open -.->|"Passive opens and polls"| no
    ledger --> report["24 · Private pilot report"]
    audits["Eligible audits, verification receipts and documented feedback"] --> report
    org["Organizer chooses to share audit"] --> summary["Allowlisted public summary"]
    summary -->|"Organizer revokes"| closed["Public summary returns 404"]
```

[Pilot inclusion rules and audit summaries](docs/PILOT_OPERATIONS.md)
</details>

React and Vite serve the organizer desk and attendee guide. The Node.js API compares evidence and checks approval against the workspace revision. Private Vercel Blob stores production records. The event-wide guide and each published workshop have stable public identities. [Full architecture and publication sequence](docs/ARCHITECTURE.md) · [Source-to-module map](docs/ARCHITECTURE.md#implementation-map)

![All 24 agents with role numbers and names across the four workflow stages](public/agent-architecture.svg)

[Open the full-size architecture map](public/agent-architecture.svg) · [Inspect a specialist in the live directory](https://eventproof-desk-9059.vercel.app/#agent-directory)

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
| Regression and specialist checks | The suite passed **94/94 tests**, up from 73 at baseline. All 24 specialists ran individually in Chromium and together on the public deployment. [Current release checks](docs/STUDIO_RELEASE.md) |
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
