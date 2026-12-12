# Prompt 06 — Organizer and guest interfaces

## Role
Frontend engineer

## Context
EventProof is a public event-discrepancy desk with read-only evidence, a revisioned organizer workflow and independently shareable arrival and calendar outputs. Dependencies: 05.

## Objective
Deliver the mobile and desktop evidence desk and standalone attendee guide.

## Tasks and implementation instructions
Use evidence-first layout, visible version/status, keyboard-accessible controls and clear busy/error states. Separate editor access from public URLs. Provide one-tap sample, editable sources, upload OCR, review, publication and recheck.

## Technical and integration requirements
Read REQUIREMENTS.md and the preceding phase outputs. Preserve capability boundaries, evidence timestamps, stale-revision behavior and public link compatibility.

## Files and expected deliverables
src/, index.html, vite.config.js

## Testing and acceptance criteria
Complete the entire flow on desktop and phone-width viewports; verify no horizontal overflow.

## Error handling
Reproduce failures with the smallest real input. Keep previous observations on remote failure. Rerun the affected interface and check downstream acceptance.

## Final report
Record files changed, checks executed, observed results, known limitations, remaining dependencies and readiness in the project checklist and testing report.
