# Prompt 02 — Workflow architecture

## Role
Systems engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 01.

## Objective
Define the state machine and API boundaries for Scout, Verifier and Coordinator.

## Tasks and implementation instructions
Store a revision per case. Draft, approve, and verify as distinct operations. Never allow a verification result to rewrite evidence automatically.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
docs/ARCHITECTURE.md, server/workflow.js

## Testing and acceptance criteria
Walk through stale approval, repeat approval and external source drift on paper and in tests.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
