# Publisher follow-up and pilot reporting

## Work from an approved edition

Open **Operations** after approving an event or session. Select a publication and choose **Record public verification**. The server reads the public guide and calendar concurrently and stores both responses as comparisons. Expand either check to inspect expected and observed values and the fetched URL. A single unavailable endpoint leaves the other result visible. EventProof deployments use a fixed application origin for these requests. The checks run only when requested.

Choose **Prepare publisher handoff** when the compared event listing conflicts with a currently approved value. The private draft includes the observed value, approved replacement and public attendee link. Copying the draft sends nothing. If you contact the publisher independently, **I contacted the publisher** records your assertion. **Check publisher again** performs an independent supported read. A match requires the original publisher event identity, the approved edition date, matching target fields, the same listing URL and an observation at or after the draft. A changed city, edition or publisher page requires review. A redirect to the reference provider cannot count as independent confirmation. For a poster or pasted announcement, supply a new observation to compare it with the draft. That comparison is labeled as supplied evidence.

## Share the minimum

Select a completed audit and **Share this summary**. The public snapshot contains the audit identifier, check time, revision, overall status, number of unresolved comparisons by type, elapsed time and sharing time. It excludes raw evidence, organizer credentials and source URLs. Later audits do not silently replace the shared snapshot. **Withdraw summary** makes the public API return HTTP 404. Someone who already copied a published snapshot may retain it.

## Measure a genuine pilot

1. Load the reference for an event you actually organize. Practice is the default.
2. Enroll the event only if the declaration applies. Enrollment binds the full organizer title, date and source URL. An organizer-entered reference uses its venue in place of the URL. If one of these identifiers changes, enroll the new event explicitly. Existing practice audits, editions and usage never become pilot evidence. Use separate workspaces for different events with identical titles, dates and locations.
3. Run an audit on your event, then reopen the same organizer browser on another date and rerun it. The report links each counted audit to its record.
4. Approve a genuine correction and use **Record public verification** on its edition. The correction metric requires at least one verified output, an actual correction and pilot classification. Repeat checks of the same publication ID count once.
5. An attendee may explicitly opt in before intentionally opening directions or clicking the calendar download. The attendee can access both actions with counting disabled.
6. Record supported repeat requests, paid-pilot agreements, unaided organizer audits or feedback-linked releases using the private evidence form. The release field checks that the supplied full Git commit exists in the public EventProof repository. The organizer attests to the connection between feedback and that commit. Use a permissioned evidence reference and omit personal details.

Metrics count actions and browser estimates. They do not establish human identity, delivery by a third-party publisher, attendance, revenue or installation of a calendar entry. The default pilot status is **Awaiting independent organizer pilot**. An attested, evidence-backed completion linked to a real-event audit is marked organizer-reported.

## Counting rules and retention

| Metric | Record and interpretation |
| --- | --- |
| Real-event audits and return dates | Only retained audit runs explicitly tagged pilot for the current event are counted. Return dates are distinct UTC calendar dates after the first qualifying date. |
| Unresolved comparisons and unreadable sources | Current findings and read errors in the most recent retained real-event audit. |
| Verified corrections | Unique approved publication IDs with a genuine conflict or amended prior edition and at least one successful independent output read. |
| Directions and calendar actions | Consenting intentional clicks only. Refreshes, views, QR loads, Readback and browser automation are excluded. |
| Browser estimate | The ledger stores an event- and workspace-specific keyed digest of a random browser identifier. Clearing local storage or using a second device can change this estimate. An ordinary private browser can self-identify incorrectly. |
| Feedback-linked releases, repeat requests and paid-pilot reports | Organizer-supplied evidence records. Commit existence is independently checked for release entries. |
| Duration | Elapsed time on the individual audit record. Network fetch and client-to-server latency are separate measures. |

The report covers the retained 30 audits, 60 output checks, 100 feedback records and 1,000 intentional actions per workspace. Interactions are stored separately with conditional writes and event-ID deduplication. Concurrent clicks do not invalidate correction approvals. Legacy workspaces and publications default to practice for measurement.

## Role verification

| Role | Input and allowed tools | Output and failure | Reproducible test |
| --- | --- | --- | --- |
| 19 Guide verifier | Approved event/session and public JSON GET | Field-by-field expected and observed, edition and scope. Marks HTTP failure unavailable and a different fact mismatch. | `role 19 guide verifier records exact expected and observed values for a mismatch` |
| 20 Calendar verifier | Approved edition and public ICS GET | Compares parsed UID, sequence, location, start and summary. The record refers to the published file. | `role 20 calendar verifier checks stable UID, edition, location and UTC start against the fetched bytes` |
| 21 External-source verifier | Approved edition, current listing and registered bounded source reader | Independent observation, supplied-evidence status, incomplete result, redirect or unavailability. | `role 21 external verifier distinguishes changed supplied evidence from an independent publisher read` |
| 22 Publisher handoff | Approved values and an actual recorded discrepancy | Copyable draft, organizer-reported contact, independently observed resolution. Blocks handoffs lacking a matching published correction. | `role 22: publisher contact and verified resolution require separate evidence` |
| 24 Pilot reporting | Actual audits, output checks, usage ledger and authenticated feedback records | Counts with record references and a timed calculation trace. Default zero and awaiting pilot when evidence is absent. | `role 24: practice and legacy runs stay outside real pilot measures` |

Run `node --test tests/operations.test.js` for isolated regression cases. Run `python tests/operations_acceptance.py <base-url>` to exercise the public routes and an anonymous phone-width browser with the archived Shipmas evidence and current supported publishers. The acceptance workspace stays in practice. The check sends no publisher message and records no feedback or attendee traffic.
