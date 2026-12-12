# EventProof verification

Tested on December 12, 2026 with Node 24.11.1, desktop Chromium and a 390 × 844 mobile viewport. Network timings were measured from the builder's machine against the public deployment. The tests use private, disposable organizer workspaces and independently opened attendee sessions.

## Results

| Area | Exercise | Result |
| --- | --- | --- |
| Extraction and provenance | Compare the archived venue excerpts, normalize dates and offsets, distinguish breakfast from doors and kickoff | Passed |
| Uncertainty | Missing data, ambiguous venues, ambiguous official dates, different event identities, partial dates and time zones | Passed |
| Import | Read JSON-LD graphs and retain fractional-second offsets. Validate known publisher URLs. Import both current pages through the production UI | Passed. Both publishers returned OJone, 12 December 2026, 10:00 +05:30 during testing |
| Provider failure | Simulate unavailable providers, retain last evidence, block a proposal from a failed official source | Passed |
| Poster | Upload a generated English poster, run actual OCR, check extracted room, save the reviewed text as OCR evidence | Passed in Chromium locally and in production |
| Organizer workflow | Clear a venue discrepancy with an alias, replace inputs, review a room conflict, invalidate a draft, approve a fresh draft and inspect history | Passed |
| Race and retries | Send competing same-revision edits. Replay an approved proposal. Publish a second edition | One competing write succeeded and one received 409. Retry preserved edition 1. A fresh approval created edition 2 |
| Privacy | Check anonymous organizer read, unpublished guide, wrong workspace credential and restricted public field projection | Passed |
| Attendee | Open an independently owned browser, read the guide, open directions, download the calendar and verify the UTC start | Passed |
| Readback | Fetch guide and ICS separately. Exercise stale guide, altered calendar start and a single unavailable output | Passed |
| Mobile and continuity | Reload the private workspace. Use mobile navigation and check viewport width | Passed. No horizontal overflow on the tested viewport |
| Build and dependencies | Vite production build and npm audit | Built successfully. The npm registry audit reported zero known vulnerabilities at verification time |

The final Node suite has 17 tests. The API script exercises the complete HTTP workflow independently, including genuine parallel requests against the private Blob store. The browser suite covers the production UI and collects uncaught page exceptions. A separate provider suite exercises live URLs. These suites were run repeatedly during bug fixing.

## Latency

| Operation | Sample | Median | p95 | Maximum or p99 |
| --- | --- | ---: | ---: | ---: |
| Extract both archived texts and compare | 40 warm-ups, 500 local operations | 0.1234 ms | 0.2190 ms | p99 0.5390 ms |
| Compare already-extracted claims | 40 warm-ups, 500 local operations | 0.0008 ms | 0.0014 ms | p99 0.0021 ms |
| Read public guide over HTTPS, including storage | Two production runs of ten sequential GETs, pooled | 145.05 ms | 599.6 ms | max 1,338.8 ms |

Production latencies use a persistent HTTP session and nearest-rank p95. The two run medians were 148.15 ms and 138.55 ms. The small sample includes a slow outlier. These figures describe this release check. They do not measure visitor traffic, simultaneous load or time to first interaction. Provider fetches use a seven-second deadline. Browser OCR downloads its model and runtime on demand, outside the initial desk load. The release build reported 78.48 kB gzip for the entry JavaScript and 2.75 kB gzip for CSS.

## Defects fixed and retested

- Compressed private Blob reads produced a weak ETag and rejected valid updates. Reads now request the stored representation. Successful updates and two-writer races were verified against production.
- The OCR runtime failed to initialize from a language byte-array object. The build now serves the English model at the name the worker resolves. Browser automation checked recognized text on an actual image.
- Imported ISO timestamps could lose an offset after fractional seconds. Tests now preserve offsets and check signed midnight rollovers and meridiem times.
- Conflicting official dates could pass a preliminary proposal check. The coordinator now requires an unambiguous date before drafting.

## Reproduce

Use the commands in the [README](README.md). The external-source check is `python tests/provider_smoke.py https://eventproof-desk-9059.vercel.app`. The release check is `python tests/release_smoke.py`. A working production instance and access to each publisher are prerequisites for the network checks.

The video was encoded from a live Chromium session. FFmpeg decoded the complete 62.67-second file and reported H.264 video at 1360 × 900, 25 fps and mono AAC narration. Sample frames across all six scenes showed the organizer desk, proposal, independent readback, attendee guide and GitHub repository. The measured audio peak was -0.3 dB. A representative desktop screenshot is included in [the repository](docs/media/evidence-desk.png).


On the final production release, a further ten guide requests had a 124.65 ms median and a 250.0 ms maximum. The anonymous release check confirmed the hosted MP4 matched the local file byte for byte, byte-range seeking returned HTTP 206, Chromium playback advanced, and the English captions loaded.
