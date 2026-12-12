# Specialist roles and execution evidence

[README](../README.md) / **Role matrix** · [Live directory](https://eventproof-desk-9059.vercel.app/#agent-directory) · [Studio journeys and execution evidence](STUDIO_WORKFLOWS.md) · [Architecture](ARCHITECTURE.md) · [Individual test runner](../scripts/test-roles.js)

The numbers identify 24 responsibilities in one application. Run `npm run test:roles` to execute 24 named checks sequentially. Run `npm test` for the broader suite, including failure, replay, concurrent-write and offline data contracts. Each role uses the tools listed below. The organizer chooses authoritative sources and authorizes publication. The no-key workflow uses local English NLP, reviewed OCR, constrained parsers and explicit decision rules.

## Collect evidence · roles 01–06

| # | Role | Input and permitted operation | Observable output or failure |
| --- | --- | --- | --- |
| 01 | Intake coordinator | Validate the two submitted source types, then read each selected input | A two-source workspace and audit, or a source-specific validation failure. An unsuccessful paired intake preserves the prior workspace. |
| 02 | Official-source reader | Read the organizer-selected HTTPS event page or saved organizer observation | Supported Event JSON-LD values, document paths, observed time and excerpt. Failed refresh retains the last success. |
| 03 | Independent-listing reader | Fetch or inspect the compared source separately | Its own observation ID, selected claims and read state. A redirect back to the reference affects its evidentiary value. |
| 04 | Session schedule reader | Read one allowlisted Sessionize All JSON endpoint | Stable provider session and room IDs, observation time, JSON pointers and differences since the previous read. |
| 05 | Poster reader | Run English Tesseract locally on a selected image, measure confidence and digest the file | Editable OCR text, marked low-confidence lines and private original transcript. An unreadable image requests a better crop or text. |
| 06 | Announcement reader | Inspect the actual supplied lines | Retained wording and named activity, venue or entrance claims. An unspecified changed entrance produces a clarification. |

## Interpret claims · roles 07–12

| # | Role | Input and permitted operation | Observable output or failure |
| --- | --- | --- | --- |
| 07 | Event identity resolver | Compare event titles and edition qualifiers. Inspect organizer-confirmed identity bound to both observations | Matched identity or a question about event and edition. A general series name is insufficient to merge conflicting city qualifiers. |
| 08 | Session resolver | Look up a provider session ID or match a unique title. Check the scope of any selected announcement | One scoped session or a request to select its ID. Conflicting scope or duplicate titles block the draft. |
| 09 | Venue resolver | Compare venue, campus, building, entrance, room, address and optional validated coordinates | Per-field status. An organizer can confirm equivalent venue names for comparable event identities. |
| 10 | Time resolver | Parse full dates, activity roles, offsets and local clocks | Date, doors, start and breakfast comparisons. Mixing zoned and unzoned times remains uncertain. |
| 11 | Evidence reviewer | Check claim excerpts against the stored observation | Missing support is flagged. A private historical observation can be opened from its audit. |
| 12 | Freshness reviewer | Inspect observation type, capture time and latest failure | Distinguishes archived, live, uploaded and entered evidence. Sessionize rereads also report the provider’s cache window. |

## Decide and publish · roles 13–18

| # | Role | Input and permitted operation | Observable output or failure |
| --- | --- | --- | --- |
| 13 | Conflict analyst | Compare fields only in an applicable event scope | Consistent, conflict, uncertain or unavailable. The desk exposes the two values and supporting source lines. |
| 14 | Impact analyst | Map disputed event fields to attendee instructions, or resolve the selected workshop and its outputs | Affected fields and scope. Unknown headcounts remain unknown. |
| 15 | Audit planner | Rank unresolved comparisons by certainty, consequence and proximity to the event | A leading issue and reason, together with the event-day offset when known. |
| 16 | Correction drafter | Select supported organizer facts or the explicitly confirmed scoped schedule value | A preview with field differences, source observations, publication targets and a proposal ID. |
| 17 | Approval coordinator | Check organizer capability, draft ID, revision, observation IDs and session scope | A stale approval receives HTTP 409. The organizer can prepare a fresh draft. |
| 18 | Publisher | Perform one conditional write of the approved edition | Stable guide URL and calendar UID. Successful approval replay preserves the edition. Another session retains its own publication. |

## Verify and follow up · roles 19–24

| # | Role | Input and permitted operation | Observable output or failure |
| --- | --- | --- | --- |
| 19 | Guide verifier | Independently GET the public guide and compare approved edition, scope and facts | Expected/observed field report, verified, mismatched or unavailable. |
| 20 | Calendar verifier | Independently fetch and parse the public ICS | Exact checks of UID, sequence, start, summary and location. A failed calendar check leaves the guide check visible. |
| 21 | External-source verifier | Reread a supported publisher or schedule. Inspect newly submitted evidence when a source is offline | A fresh observation, cache-window qualification, independent match, continued discrepancy, or inability to verify. |
| 22 | Publisher handoff assistant | Compose a copyable draft from an approved publication and a conflicting listing | Draft, organizer-reported contact and observed resolution are separate states. No messages are sent automatically. |
| 23 | Attendee recovery assistant | Read only the public approved edition when the attendee asks for help | Confirmed destination, optional room and entrance, directions and session selection. An open device can display the last confirmed guide offline. |
| 24 | Pilot reporting assistant | Read opt-in real-event audits, verified corrections, voluntary actions and documented feedback | Counts linked to retained records. Practice, pre-enrollment actions and automatic guide refreshes do not establish customer use. |

## Which roles ran

Open **Change history** or **Agent review** to inspect actual event run IDs, tool names, timestamps, results and observation references. Session traces are available in **Sessions**. Publishing and pilot evidence is available in **Operations**. The attendee recovery decision can be inspected in the public guide. Network reads only occur in the steps that require them. The stored source inspectors report when they inspected an existing observation.

- **Archived venue replay (01–03, 07, 09–15 on review).** Source and claim review reads the two stored observations. A user-triggered proposal and approval activate roles 16–18. Public readback activates 19 and 20. Handoff activates 22 only when requested.
- **Current publisher comparison (01–03, 07, 09–15, 21; pasted announcement adds 06).** A two-URL audit reads both publishers, resolves event identity and compares the observed venue and activity times. The real-source acceptance script then switches the comparison input to an actual organizer briefing excerpt. This activates announcement inspection and requests missing event-identity evidence.
- **Real session publication.** The Sessionize acceptance test uses a real published schedule in an isolated practice workspace. It exercises 04, 08, 16, 17, 18, 19, 20 and a schedule reread. Offline fixtures separately establish that changing one room preserves another session byte for byte.
- **Attendee and pilot (19, 20, 22–24 when requested).** Opening recovery triggers 23 on the approved public edition. The real-source operational acceptance requests report 24 and verifies that an entire practice run leaves customer metrics at zero. No external organizer completion or paid pilot has been claimed.

[Operator guide](OPERATOR_GUIDE.md) · [Session source, tests and cache policy](SESSION_SCHEDULE.md) · [Attendee checks](ATTENDEE_GUIDE.md) · [Pilot methodology](PILOT_OPERATIONS.md)
