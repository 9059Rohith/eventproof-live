# Prompt 08 — Public release

## Role
Release engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 07.

## Objective
Create a distinct public repository, deploy a durable instance and verify unsigned-in use.

## Tasks and implementation instructions
Use a fresh repository and hosting project. Exclude credentials and local databases. Verify health, HTTPS, origin permissions and an anonymous browser session.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
vercel.json, .gitignore, .env.example, README.md

## Testing and acceptance criteria
Live link is public; published case is visible from an independent browser session.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
