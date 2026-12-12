# EventProof release verification

The [studio release report](docs/STUDIO_RELEASE.md) covers the current workbench, assistant, directory, integrations and film. The results below describe the pre-redesign workflow release.

Tested December 12, 2026 with Node.js 24, Python and Chromium. The 24 existing tests passed before the upgrade. The expanded suite passed **73 of 73 tests**. The separate sequential runner also passed **24 of 24 specialist roles**. The Vite production build passed. The npm registry audit reported zero known vulnerabilities for the installed tree. [Role matrix](docs/ROLE_MATRIX.md) · [Previous release measurements](https://github.com/9059Rohith/eventproof-live/blob/d30960a/TESTING_REPORT.md)

## Acceptance results

| # | Requirement | Observed result |
| --- | --- | --- |
| 1 | Current sources agree | On the public deployment, Chromium submitted the Luma and Palaner URLs, saw “No conflict found in the checked sources” and found OJone on both. Palaner redirected its submitted URL to another page on its own site. |
| 2 | Archived discrepancy | The desk labels the original OJone and Zo House observations with their capture dates. A live read shows a new observation. |
| 3 | Unstructured input | A deployed practice workspace preserved the exact supplied Bengaluru venue line. Browser OCR also processed the existing EventProof artwork as a project poster. |
| 4 | Ambiguous identity or instruction | The real briefing excerpt lacks the event name. Paired with the live reference, it requested clarification. Local regressions cover city suffixes, missing entrances and duplicate session titles. |
| 5 | Source failure | Local controlled provider failures after success retained the prior evidence ID, wording and timestamp. The audit reported unavailability. |
| 6 | Approval races and retries | HTTP and workflow tests exercised competing writes, stale rejection and duplicate approval. An accepted proposal produced one edition. |
| 7 | Independent session updates | Production imported 603 sessions and 37 rooms from a public Sessionize schedule and published a practice session. An offline regression changed one room and compared the other session’s guide and ICS before and after. |
| 8 | Independent output reads | An actual production session produced verified guide and calendar reads. Separate regression tests caused a mismatched or unavailable output while preserving the other result. |
| 9 | Stable attendee link and updated edition | A separate phone-width Chromium context opened the production session URL without login. Automated checks covered the QR contents, an updated edition and reopening a cached guide offline. A physical camera and handset test is pending. |
| 10 | Usage isolation | Practice acceptance retained zero pilot activity. Tests exclude polling, automation and editor sessions, require an intentional action and consent, deduplicate action IDs and isolate event enrollments. |
| 11 | Outside organizer | **Awaiting pilot.** A real organizer must complete the audit unaided before it can count. |
| 12 | Previously shared links | A real guide created on the pre-upgrade production release opened on the new deployment. The public JSON projection was identical and its ICS matched byte for byte. |

Live event, announcement and schedule checks run in isolated practice workspaces. Local fixture-based API and browser smoke scripts restrict execution to loopback. Deliberately failed upstream reads and conflicting sessions use controlled regression inputs. [Session evidence](docs/SESSION_SCHEDULE.md) · [Pilot evidence](docs/PILOT_OPERATIONS.md) · [Accessibility and attendee test method](docs/ATTENDEE_GUIDE.md)

## Deployed browser and privacy checks

The final public build passed the full attendee script. ZXing decoded the actual event QR and scoped workshop QR to their exact public URLs. Chromium downloaded the published ICS, opened a fresh attendee session, displayed a changed edition, reopened a cached guide offline and refreshed after reconnection. The dedicated accessibility run recorded zero detected WCAG 2.0/2.1 A/AA violations across eight tested screens. This was automated browser testing.

The final operations script verified both public outputs, followed the real Palaner redirect and left the handoff open for review. The anonymous summary exposed seven allowlisted fields and returned HTTP 404 after the organizer revoked it. Every pilot metric remained zero throughout the practice run. The deployed JavaScript and CSS entry files matched the local production build byte for byte.

## Latency

Twenty consecutive HTTPS reads of one pre-upgrade public guide on the upgraded deployment took **138.1 ms median**, **199.1 ms p95** and **202.1 ms maximum** from the builder's machine using one HTTP session. On 500 warm local runs, extracting and comparing the archived texts took **0.541 ms median** and **2.279 ms p95**. Comparing stored claims took **0.008 ms p95**. These measure one guide and one source pair. First-use OCR, cold start and external publisher latency have separate costs.

## Reproduce the checks

Run the Node commands and local regression commands in the README. The real-source scripts below take a base URL. Public acceptance uses genuine source material and leaves the workspace in practice. Install the Python requirements and Chromium before running them. The Python requirements include ZXing for independent QR decoding.

```sh
npm test
npm run test:roles
npm run build
npm audit
npm run bench
python tests/real_event_acceptance.py <base-url>
python tests/session_acceptance.py <base-url>
python tests/operations_acceptance.py <base-url>
python tests/attendee_browser.py <base-url> --offline-reload --accessibility
```

[Operator guide](docs/OPERATOR_GUIDE.md) · [Published application](https://eventproof-desk-9059.vercel.app) · [Implementation and test code](tests/)
