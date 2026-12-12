# Session schedule operations

[README](../README.md) / **Session operations** · [Architecture](ARCHITECTURE.md) · [Organizer guide](OPERATOR_GUIDE.md)

![A scoped approval binds one provider session to its own public guide and calendar while other editions stay intact](media/session-scope.svg)

## Connect a published schedule

In **Sources**, identify the event and its confirmed venue in the organizer reference. Under **Sessions**, paste an organizer-selected Sessionize JSON endpoint of the form `https://sessionize.com/api/v2/{endpointId}/view/All` and confirm which event it describes. A returned schedule may omit unannounced times and rooms. The importer preserves such rows, and the publication step requires a valid room and start.

The server admits the Sessionize HTTPS host and All endpoint, rejects redirects, limits a response to 4 MiB and waits up to 8.5 seconds. It accepts up to 1,200 sessions and 500 rooms. It retains titles, IDs, room names, starts and JSON locations. Speaker profiles and contact data do not enter the workspace. Sessionize documents an upstream cache of up to five minutes. [Provider API documentation](https://sessionize.com/playbook/api/)

## Approve the smallest change

1. Search by title or provider session ID. Select the exact session, which shows the publisher's start, room, observation time and source location. Identical titles can belong to different rooms or dates. The stable session identifier resolves the ambiguity.
2. Select the room you have confirmed. For a publisher-local start, enter the UTC offset in force **on the session date**. The UI preserves the distinction between a provider timestamp and an organizer-supplied offset.
3. If an announcement supports a change, use **Attach a session announcement** and paste the exact wording. The reader accepts separate `Session ID:` or `Session:` and `Room:` lines, or a quoted session title followed by “moves to” and a room. A second session with that title requires its explicit provider ID. Select **Prepare session correction**. The private draft binds the provider session ID, room IDs, source observation and organizer reference revision. Inspect the previous and proposed room, destination, date, start and publication targets.
4. Select **Approve session edition**. The stable attendee link and iCalendar UID belong to this session. Other session editions and the event-wide publication keep their existing content. Replaying a completed approval returns the same edition. A changed workspace or source requires a fresh draft.
5. **Verify session outputs** fetches the attendees' current guide and calendar. Open the field comparison for the expected and observed values. Use **Open session guide**, **Copy attendee link**, or **Show QR**. QR content is the public session URL.
6. Use **Refresh session schedule** to compare the independently fetched provider schedule with approved session editions. Refreshes preserve the previous successful observation time and expose differences in titles, times, room IDs and room names. An unreadable provider retains the prior observation and marks it unavailable. A mismatch immediately after publication may still be within Sessionize’s documented cache window.

## Data and compatibility

A scope identifies a provider endpoint and session. A provider session ID can therefore be reused by another event without sharing a calendar identity. The session query parameter selects the scoped publication. Older attendees can continue using the original event-wide link. Approval stores a private source excerpt and JSON locations for the most recent 60 session approvals. Up to 32 recent session-operation traces remain available in the workspace. No schedule is polled in the background.

| Role | Input and tool | Result or blocker |
| --- | --- | --- |
| 04 · Session schedule reader | Organizer-selected Sessionize All URL, bounded HTTPS fetch and schema reader | Immutable observed schedule, IDs, source locations, previous successful read and changes. Blocks an invalid endpoint, duplicate identifiers or unacceptable payload. |
| 08 · Session resolver | Current observed schedule plus explicit session and room IDs | A single session scope. An ambiguous title, missing room, unavailable start or unconfirmed event identity stops drafting. |
| 16 · Correction drafter | Session, organizer reference and confirmed destination | Revision-bound draft with before/after facts, source IDs and exact guide/calendar summary. |
| 17 · Approval coordinator | Draft ID, workspace revision, session ID and source observation IDs | Rejects stale approval or authorizes one scoped edition. |
| 18 · Publisher | Approved scoped facts | Public guide and calendar edition derived from one atomic write. |
| 19–20 · Output verifiers | Public session guide and ICS URLs | Independent checks of actual output values. |
| 21 · External-source verifier | Newly fetched provider records and existing session publications | Expected versus observed title, scoped room and start, or explicit unavailability. |

## Acceptance evidence

The end-to-end test passed locally and on the [production deployment](https://eventproof-desk-9059.vercel.app/) on December 12, 2026. Both runs imported the public KubeCon + CloudNativeCon North America 2026 schedule. It returned **603 sessions and 37 rooms**. The test published a clean practice copy of registration session **1304040** using the provider's room. The official event site gives MST (UTC−07:00) for that edition. Browser tests confirmed the published calendar start of **2026-11-08 15:00 UTC**, decoded the scoped QR, opened it in a separate phone-width Chromium context, and verified both outputs before refreshing the provider. No source publisher was edited. [Organizer schedule](https://events.linuxfoundation.org/kubecon-cloudnativecon-north-america/program/schedule/) · [Published schedule JSON](https://sessionize.com/api/v2/svi82w6c/view/All)

The room-change and isolation tests use offline regression fixtures. They assert byte-identical ICS and identical facts for the unaffected session. The external acceptance script performs a clean publication with real schedule values, in a practice workspace.

```sh
node --test tests/sessions.test.js
python -m pip install -r tests/session-requirements.txt
python -m playwright install chromium
python tests/session_acceptance.py http://127.0.0.1:4173
```
