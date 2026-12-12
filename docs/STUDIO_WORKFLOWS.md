# Specialist practice studio

The organizer can run an individual specialist from **Agent directory**, launch a complete practice workflow from **Workflow studio**, and inspect the resulting records in **Run analytics**. The studio creates separate practice workspaces through the same authenticated HTTP API used by the organizer desk. A stored organizer workspace and its published links keep their existing scope. Practice counts as product execution in the local studio view. The customer ledger excludes it.

## Run all 24 roles

Choose **All 24 specialists** and **Publish practice guide and run**. This authorizes an OJone edition in a new practice workspace. Several branches start together. The graph shows their actual dependencies. A saved step contains its timestamps, tool output, evidence references and the roles the tool actually invoked.

| Stage | Roles whose records it demonstrates | Material and result |
| --- | --- | --- |
| Compare archived venue claims | 01–03, 07, 09–15 | Compares the archived Bengaluru reference and listing. Preserves the OJone / Zo House discrepancy as historical evidence. |
| Read the project poster | 05 | Decodes the supplied EventProof project artwork with browser Tesseract. Saves its transcript and SHA-256 digest as private practice evidence. This input demonstrates reading artwork. |
| Inspect the organizer briefing | 06 | Inspects the venue line from the supplied Bengaluru briefing. A missing event title remains an identity question. |
| Import and resolve a scheduled session | 04 and 08, with a scoped draft from 16 | Reads the public KubeCon + CloudNativeCon North America 2026 schedule and selects registration session 1304040. This branch has its own workspace. |
| Prepare the venue correction | 16 | Compares prior publication values with the archived organizer facts. Preserves the observation and draft IDs. |
| Approve and publish a practice edition | 17–18 | Validates the proposal revision and observations. Publishes the attendee URL for the archived OJone practice guide. |
| Read back the guide and calendar | 19–20 | Fetches the two public endpoints independently and compares expected and observed values. A failed or mismatched output marks this stage failed. |
| Read current public listings | 21, with applicable audit roles | Reads live supported sources separately from the archive. Both URLs, observation times and freshness results appear in the stage output. |
| Draft a publisher handoff | 22 | Composes an evidence-linked draft for the external publisher. Sending a message is outside this workflow. |
| Open the guest destination | 23 | Fetches the published guide through the guest endpoint and executes the same recovery decision used by the attendee screen. |
| Read the practice ledger | 24 | Reads scoped eligible audits, verifications, and intentional actions. Practice activity leaves qualifying customer counts at zero. |

The poster is project artwork. The parsed announcement, session schedule and historical venue observations have distinct origins. None of the unrelated materials is merged into the published Bengaluru destination. [Schedule source and timing provenance](SESSION_SCHEDULE.md) · [Event acceptance](../tests/real_event_acceptance.py)

## Individual execution and saved workflows

1. Open a profile. Read its input, permitted tool and expected result. Text-reading roles can inspect alternate wording. The poster reader accepts a local image, the session resolver accepts a provider session ID, and the external reader accepts supported event-page URLs.
2. Run the specialist. Required prerequisites execute too. Read the stage output and role receipts to see which checks ran. If the material never activated a requested role, the run reports partial coverage.
3. In **Configure steps**, name a workflow and choose the required roles. The editor includes their mandatory prerequisites. You can add another stage dependency. A cycle is rejected before execution.
4. Save the workflow to reuse it in this browser workspace. **Pause between stages** lets in-flight reads finish. **Stop queued stages** stops future stages. A failed prerequisite blocks its dependent stages. Retrying a failed stage uses a fresh practice case and repeats its prerequisites. File-based retries require selecting the upload again.
5. Select an earlier run to inspect its receipts. The browser retains the most recent 16 practice runs per organizer workspace. Browser storage availability and device ownership govern retention. Reloading a page during a run interrupts the browser coordinator. The API can still finish a request it has already received. Open any recorded public link to inspect a completed publication.

A compound tool can emit several synchronous specialist records in a single response. The graph tracks request stages while they run. Each specialist’s measured timestamps appear when the tool returns. There is no artificial delay or simulated conversation. The local dashboard measures these retained practice executions separately from customer adoption.

## Implementation and checks

- [Role contracts, dependency planning and concurrent runner](../shared/studioPlan.js)
- [Practice source adapters, evidence receipts and browser history](../src/studioRunner.js)
- [Directory, workflow editor, run graph and analytics](../src/Studio.jsx)
- [Isolated graph tests](../tests/studio.test.js) and [real browser acceptance](../tests/studio_acceptance.py)

```sh
node --test tests/studio.test.js
python tests/studio_acceptance.py http://127.0.0.1:4173 --each
```

The browser suite uses a real poster, published schedule and listed publisher URLs. The optional individual-profile pass observes the server’s per-IP rate limit.

## Release observations

On December 12, 2026, each of the 24 individual profiles was opened and executed in Chromium against the local app. Every run returned a tool record identifying the selected specialist. The integrated public run `3b49b744-27bc-4bcb-8365-8e24043af7ba` completed all 12 stages and returned all 24 distinct role IDs. Its independently opened guest guide displayed OJone. All qualifying pilot counts remained zero. Run IDs identify records retained by the browser that ran them.

The public browser check also saved a custom workflow, reloaded it, ran it, opened the analytics drilldown, and tested a mobile-width profile with no uncaught browser exceptions. The six isolated scheduler tests cover real prerequisites, parallel branches, stage failure, cycle rejection, pause/resume and stopping queued work. The [local-only interruption regression](../tests/studio_interruption.py) holds a request across a reload and checks the link between the interrupted run and a fresh retry.
