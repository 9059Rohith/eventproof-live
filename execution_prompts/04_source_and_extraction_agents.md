# Prompt 04 — Source and extraction agents

## Role
NLP engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 02.

## Objective
Ingest dated public examples, authorized URLs, pasted announcements and poster text. Preserve excerpts, roles and observation times.

## Tasks and implementation instructions
Allowlist HTTPS source providers. Apply time and byte limits. Extract event, venue, room, date and labeled times. Use an embedded language model for tokenization and entity support.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
server/evidence.js, server/sources.js

## Testing and acceptance criteria
Run text fixtures for aliases, ambiguous or absent values, different activities, event identity, source failures and explicit contradictions.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
