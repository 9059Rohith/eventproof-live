# EventProof architecture

[README](../README.md) / **Architecture** · [Role contracts](ROLE_MATRIX.md) · [Release evidence](../TESTING_REPORT.md)

An organizer’s workspace holds the evidence and the decision. Attendees receive a scoped projection of the approved edition. This separation lets a guest open a QR link while the organizer keeps source excerpts, drafts and editing credentials private.

## Components and trust boundaries

![Runtime diagram showing browser clients, Vercel static assets, Node API, production Blob and local SQLite](media/runtime-storage.svg)

The public site serves the Vite build. Organizer and attendee clients use different API routes within the same function. For the journey from publisher input to attendee output, see the [evidence flow diagram](../README.md#system-architecture).

| Boundary | Runs here | Data and access |
| --- | --- | --- |
| Organizer browser | React desk, source editor, Tesseract OCR, proposal review | Holds a random editing capability locally. The organizer reviews the transcript before saving it. Clearing browser storage removes local editing access. |
| Node.js API on Vercel | Bounded imports, extraction, audits, approvals and verification | Checks the capability on organizer routes. Restricts publisher URLs and bounds response size and elapsed time. |
| Private storage | Vercel Blob in production or SQLite locally | Stores the capability digest, evidence, audit history, drafts, editions and verification receipts. A separate ledger holds qualifying usage events. |
| Attendee browser | Public guide, directions, calendar, session selection and offline recovery | Reads approved facts and edition metadata. A prior successful online visit supplies the cached guide for offline use. |
| Independent publishers | Luma, Palaner and Sessionize | Supply observed facts. Their owners control their listings. The organizer can prepare a handoff and later reread a publisher. |

## Evidence and execution

A two-source intake reads both selected inputs before saving a workspace revision. URL evidence retains the submitted and final URLs, provider field paths, exact values and observation time. Announcements preserve quoted lines. Reviewed OCR retains its original transcript and digest. A failed refresh preserves the last successful observation and records the failure.

The comparison checks event identity before reconciling venue, campus, building, entrance, room, address or coordinates. Time checks distinguish the date, start, doors and breakfast. An ambiguous match raises a question for the organizer. Each saved audit has a run ID, referenced observations, per-role results and changes since the previous run. Legacy observations receive stable derived IDs. [Evidence extraction](../server/evidence.js) · [Audit records and retention](../server/audits.js)

**Agent review** inspects the current revision without writing a draft or fetching a publisher. Its scout summarizes source coverage, its verifier compares claims, and its coordinator recommends the next action. **Recheck sources** refreshes the selected evidence and saves a run. **Approve and publish** is a separate organizer action. [Review implementation](../server/agents.js) · [Role matrix](ROLE_MATRIX.md)

## Approval and independent verification

![Sequence from preparing a revision-bound draft through conditional publication and independent public guide and calendar reads](media/publication-sequence.svg)

The proposal records the source observation IDs, affected scope and the workspace revision. Approval checks those bindings. SQLite validates the revision on write and Blob checks the stored ETag. A competing edit produces HTTP 409. Replaying the most recently accepted approval returns its existing edition. [Event workflow](../server/workflow.js) · [Storage implementation](../server/store.js)

| Read after approval | Compared with the approved edition |
| --- | --- |
| Public guide JSON | Workspace identity when present, edition, session scope and each published fact |
| Public iCalendar file | UID, edition sequence, start, event title and location |
| External listing | A newly observed source, redirect, continued conflict or read failure. Supplied text and posters require new evidence. |

Operations fetches the guide and calendar in parallel. Each result can independently report a match, mismatch or unavailability. A receipt ties the observed values to the edition and proposal ID. A calendar check establishes what the published file contains at read time. [Verification implementation](../shared/readback.js) · [Operations receipts](../server/operations.js)

## Session scope and reporting

A Sessionize endpoint ID plus provider session ID identifies a workshop. Its draft binds the room and time to the observed schedule and the organizer’s selections. Publishing one workshop advances that scope’s edition. The event-wide guide and other sessions retain their own approved values. [Session scope diagram](SESSION_SCHEDULE.md)

Practice is the default. Real-event reporting requires explicit enrollment and records eligible actions for the enrolled event. An intentional, consented directions or calendar action can qualify. Opening a guide or polling for an edition does not count as an attendee action. Public audit summaries are opt-in, limited to selected fields and revocable. [Pilot reporting and limits](PILOT_OPERATIONS.md)

## Agent studio and conversational routing

![All 24 agents with role numbers and names across the four workflow stages](../public/agent-architecture.svg)

```mermaid
flowchart TD
  Desk[Organizer desk] --> Plan[Scenario or selected role]
  Chat[Workspace assistant] --> Audit[Capability-checked evidence tools]
  Chat --> Plan
  Plan --> Graph[Dependency graph in organizer browser]
  Graph --> Readers[Independent source, OCR and schedule branches]
  Graph --> Proposal[Practice draft and explicit approval]
  Readers --> Receipts[Role-specific records and observed results]
  Proposal --> Public[Public practice guide and calendar]
  Public --> Verify[Independent HTTP readback]
  Verify --> Receipts
  Receipts --> History[Browser-scoped run history and analytics]
  Audit --> Answer[Grounded response with evidence]
```

The studio orchestrates operations against isolated practice cases. Dependencies determine what can run in parallel and which downstream steps block after failure. The operator can pause dispatch of new stages. Server-side publication and evidence invariants also apply to these requests. The browser retains a bounded history of the run and its role records. Customer metrics and practice instrumentation are separate. [Plan contracts](../shared/studioPlan.js) · [Execution coordinator](../src/studioRunner.js)

The assistant checks the organizer capability, routes the question to tools and can stream progress and an evidence-based response. Hosted model use is opt-in. Google credentials and WhatsApp webhook secrets live on the server. The WhatsApp path reads a designated public edition. [Assistant](../server/assistant.js) · [Provider configuration](ASSISTANT_INTEGRATIONS.md)

## Implementation map

| To inspect | Start here |
| --- | --- |
| HTTP routes, authorization and public projections | [API router](../server/api.js) · [Deployment settings](../vercel.json) |
| Supported event pages and session schedules | [Event source reader](../server/sources.js) · [Sessionize reader](../server/sessionize.js) |
| Event and scoped session approvals | [Event workflow](../server/workflow.js) · [Session workflow](../server/sessions.js) |
| Calendar output and value-by-value readback | [Calendar writer](../server/calendar.js) · [Shared verifier](../shared/readback.js) |
| Guest URL, directions and offline shell | [Attendee logic](../src/attendee.js) · [Service worker](../public/guide-offline.js) |
| Regression and public acceptance results | [Testing report](../TESTING_REPORT.md) · [Test suites](../tests/) |

Vercel serves the static build and runs the API function in Mumbai (`bom1`). API responses use `no-store`. The attendee browser separately retains its last confirmed public guide for offline recovery. Workspace history is bounded, the mutation limiter runs per function instance, and editor access stays in the browser holding the capability.
