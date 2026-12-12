# EventProof execution plan

Priority is the verified end-to-end correction flow, then production evidence and media. Estimates are engineering time, not delivery promises.

## 01 Requirements and baseline

Objective and rationale — Translate the venue discrepancy into a checkable organizer decision. Record actor roles, inputs, scope and judging evidence.

Implementation and tasks — Compare the public Luma and Palaner sources. Treat the named sample as a dated observation. Define unverified, matched and conflicting outcomes.

Files and output — REQUIREMENTS.md, RISK_REGISTER.md

Dependencies — New project; existing AutoDemand remains independent.. Priority P0. Estimate 15 min.

Tests, acceptance and verification — Both seed sources are attributed. A user can inspect evidence before approval.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 02 Workflow architecture

Objective and rationale — Define the state machine and API boundaries for Scout, Verifier and Coordinator.

Implementation and tasks — Store a revision per case. Draft, approve, and verify as distinct operations. Never allow a verification result to rewrite evidence automatically.

Files and output — docs/ARCHITECTURE.md, server/workflow.js

Dependencies — 01. Priority P0. Estimate 20 min.

Tests, acceptance and verification — Walk through stale approval, repeat approval and external source drift on paper and in tests.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 03 Private storage and authorization

Objective and rationale — Implement local transactional storage and durable production state.

Implementation and tasks — Hash organizer capabilities at rest. Read before compare-and-swap writes. Project only public arrival fields. Pick the existing authorized hosting account.

Files and output — server/store.js, server/api.js

Dependencies — 02. Priority P0. Estimate 35 min.

Tests, acceptance and verification — Restart with the same data; concurrent writes have one winner; attendee endpoints exclude organizer data.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 04 Source and extraction agents

Objective and rationale — Ingest dated public examples, authorized URLs, pasted announcements and poster text. Preserve excerpts, roles and observation times.

Implementation and tasks — Allowlist HTTPS source providers. Apply time and byte limits. Extract event, venue, room, date and labeled times. Use an embedded language model for tokenization and entity support.

Files and output — server/evidence.js, server/sources.js

Dependencies — 02. Priority P0. Estimate 45 min.

Tests, acceptance and verification — Run text fixtures for aliases, ambiguous or absent values, different activities, event identity, source failures and explicit contradictions.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 05 Correction and verification

Objective and rationale — Implement revision-bound proposals, correction drafts, attendee guide and calendar.

Implementation and tasks — Publish on organizer approval only. Invalidate old drafts on edits. Check published output independently against the accepted reference. Log outcomes and preserve last successful evidence on source failure.

Files and output — server/workflow.js, server/calendar.js, api/index.js

Dependencies — 03,04. Priority P0. Estimate 45 min.

Tests, acceptance and verification — Recheck after approval reports guide and calendar status and leaves third-party claims stale until the source changes.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 06 Organizer and guest interfaces

Objective and rationale — Deliver the mobile and desktop evidence desk and standalone attendee guide.

Implementation and tasks — Use evidence-first layout, visible version/status, keyboard-accessible controls and clear busy/error states. Separate editor access from public URLs. Provide one-tap sample, editable sources, upload OCR, review, publication and recheck.

Files and output — src/, index.html, vite.config.js

Dependencies — 05. Priority P0. Estimate 60 min.

Tests, acceptance and verification — Complete the entire flow on desktop and phone-width viewports; verify no horizontal overflow.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 07 Validation and performance

Objective and rationale — Test normal, ambiguous and failing paths repeatedly and measure critical operations.

Implementation and tasks — Use Node tests and Chromium automation against real routes. Measure computation separately from network/storage and report percentiles with sample counts. Verify permission boundaries with ordinary negative tests.

Files and output — tests/, scripts/, TESTING_REPORT.md

Dependencies — 06. Priority P0. Estimate 40 min.

Tests, acceptance and verification — Tests pass on repeated runs; documented results are backed by command output.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 08 Public release

Objective and rationale — Create a distinct public repository, deploy a durable instance and verify unsigned-in use.

Implementation and tasks — Use a fresh repository and hosting project. Exclude credentials and local databases. Verify health, HTTPS, origin permissions and an anonymous browser session.

Files and output — vercel.json, .gitignore, .env.example, README.md

Dependencies — 07. Priority P0. Estimate 30 min.

Tests, acceptance and verification — Live link is public; published case is visible from an independent browser session.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 09 Documentation and video

Objective and rationale — Publish a narrated recording of the actual production workflow.

Implementation and tasks — Capture a real session. Show findings, approval, public arrival guide and recheck. Link the video and public repo. Keep secrets and third-party identities off screen.

Files and output — DEMO_VIDEO_PLAN.md, docs/RECORDING_SCRIPT.md, docs/media/, README.md

Dependencies — 08. Priority P0. Estimate 30 min.

Tests, acceptance and verification — Inspect frame playback and audio duration; anonymously request the public media link.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.

## 10 Final acceptance

Objective and rationale — Recheck deliverables and expose verified limitations.

Implementation and tasks — Review source vs deployed behavior, regression results, video and links. Document outstanding issues and avoid projecting a competition result.

Files and output — FINAL_DELIVERY_REPORT.md, TASK_CHECKLIST.md, TESTING_REPORT.md

Dependencies — 09. Priority P0. Estimate 15 min.

Tests, acceptance and verification — All accessible artifacts verified and external blockers explicitly identified.

Failure handling — reproduce the failing contract, preserve the previous good state, correct the implementation and rerun the dependent workflow.

Tools — Node 24, Git, browser automation, Vercel or source review as applicable.
