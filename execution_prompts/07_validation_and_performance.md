# Prompt 07 — Validation and performance

## Role
QA engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 06.

## Objective
Test normal, ambiguous and failing paths repeatedly and measure critical operations.

## Tasks and implementation instructions
Use Node tests and Chromium automation against real routes. Measure computation separately from network/storage and report percentiles with sample counts. Verify permission boundaries with ordinary negative tests.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
tests/, scripts/, TESTING_REPORT.md

## Testing and acceptance criteria
Tests pass on repeated runs; documented results are backed by command output.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
