# Prompt 03 — Private storage and authorization

## Role
Backend engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 02.

## Objective
Implement local transactional storage and durable production state.

## Tasks and implementation instructions
Hash organizer capabilities at rest. Read before compare-and-swap writes. Project only public arrival fields. Pick the existing authorized hosting account.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
server/store.js, server/api.js

## Testing and acceptance criteria
Restart with the same data; concurrent writes have one winner; attendee endpoints exclude organizer data.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
