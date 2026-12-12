# Prompt 05 — Correction and verification

## Role
Workflow engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 03,04.

## Objective
Implement revision-bound proposals, correction drafts, attendee guide and calendar.

## Tasks and implementation instructions
Publish on organizer approval only. Invalidate old drafts on edits. Check published output independently against the accepted reference. Log outcomes and preserve last successful evidence on source failure.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
server/workflow.js, server/calendar.js, api/index.js

## Testing and acceptance criteria
Recheck after approval reports guide and calendar status and leaves third-party claims stale until the source changes.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
