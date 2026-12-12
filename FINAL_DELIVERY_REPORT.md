# EventProof delivery

## Product and track

EventProof helps organizers settle conflicting venue, room and schedule claims. Each correction has inspectable source evidence, organizer approval and a revision. Attendees receive a public guide and calendar. Open Build is the recommended Merry Shipmas track.

## Public deliverables

- [Launch EventProof](https://eventproof-desk-9059.vercel.app)
- [Browse the public GitHub repository](https://github.com/9059Rohith/eventproof-live)
- [Watch the narrated live demonstration](https://eventproof-desk-9059.vercel.app/demo/)
- [Download the MP4](https://eventproof-desk-9059.vercel.app/media/eventproof-demo.mp4)

## Implementation

| Phase | Completed work |
| --- | --- |
| Requirements and planning | Defined acceptance around the real Bengaluru venue discrepancy. Wrote a master plan and ten independently usable prompts. |
| Architecture and storage | Defined organizer and attendee boundaries, SQLite and private Blob persistence, revisioned writes and bounded source reads. |
| Evidence and analysis | Implemented structured URL ingestion, pasted input, on-device English OCR, local NLP, calendar normalization, ambiguity and alias handling. |
| Correction and verification | Bound drafts to a revision. Produced stable-UID calendars, attendee guides and independent readback checks. |
| Product interfaces | Delivered a responsive evidence desk, private three-agent review, source editor, history, public attendee guide, recovery directions and calendar download. |
| Verification and performance | Exercised the entire workflow locally and in production, including a simultaneous-write race and browser OCR. Recorded warm-compute and production-network latency. |
| Release and demonstration | Published public source and deployment. Recorded the actual live interface with narration and captions. |

## Technology and evidence

React, Vite, Node.js 24, WinkNLP, chrono-node, Tesseract, SQLite and private Vercel Blob. The test tooling uses Node's test runner, Python, Chromium and Playwright. FFmpeg encodes the screen recording.

The 24 unit tests, production API regression and browser scenarios cover the main path and failure cases. Timing methodology, defects and rerun instructions are in the [testing report](TESTING_REPORT.md).

[Setup and evaluator walkthrough](README.md) · [Requirements](REQUIREMENTS.md) · [Plan](PROJECT_EXECUTION_PLAN.md) · [Prompts](execution_prompts/) · [Roadmap](IMPLEMENTATION_ROADMAP.md) · [Risks](RISK_REGISTER.md) · [Architecture](docs/ARCHITECTURE.md) · [Checklist](TASK_CHECKLIST.md) · [Video plan](DEMO_VIDEO_PLAN.md) · [Script](docs/RECORDING_SCRIPT.md)

## Completion and limits

The product, public repository and narrated demo are delivered. The seeded disagreement is historical. During live testing both current event sources named OJone. Third-party listing owners retain publishing authority. OCR supports English. Editing access belongs to the browser that created a workspace. The in-process limiter bounds requests within an API instance and does not implement a distributed quota. The app uses local NLP and deterministic workflow orchestration.

Organizer enrollment, the peer-feedback gate and competition submission are separate from product delivery. No prize or selection outcome has been established.
