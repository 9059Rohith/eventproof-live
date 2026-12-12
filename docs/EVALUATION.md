# Paired evaluation on real event amendments

Six external public notices supplied twelve field labels. The issuing organizations explicitly identified a change of room, address or date. Two Houston notices and one federal hearing notice also explicitly identified unchanged dates and times. These are operational judgments made by the publishers before EventProof existed. The release includes the source URLs, locators and field transcriptions for independent review. [Frozen material](../tests/evaluation-materials.json) · [Replay code](../tests/evaluation-replay.mjs)

## Scope and independence

The original is the public pre-redesign release at `42ecc37`. The candidate uses the current checkout's actual extraction, date/time and comparison code. Both consume the same locked cases and dependencies. The material was assembled separately from the application and its demonstrations and frozen before the first prediction. No evaluation case is a customer interaction. No accuracy improvement is attributed to the interface redesign.

The evaluation operator transcribed the notices into a reproducible pair of evidence records per event. Each pair uses the same supplied identity. In the named-field condition, the records also identify the field for each factual value. In the fragment condition only the values and shared event identity are supplied, in the same order. Both are diagnostic inputs. Neither involves running an OCR system over an original PDF or crawling an entire announcement. The old and new values come from the correction notice, which sometimes describes an earlier notice rather than reproducing it. When the publisher declares an unchanged clock or date, its value appears on both sides. The unknown old room and missing year remain unknown.

The labels are third-party publisher statements mapped to EventProof's fields, with no second independent review of the transcription and no blinded user study of the interface. Selection used notices explicitly disclosing amendments. The sample is too small and too concentrated on changes to estimate population accuracy, generalize to unstructured announcements, or support a customer claim.

## Clock precision update

The [interactive report](https://eventproof-desk-9059.vercel.app/evaluation/) runs the release engine at build time on the named-field transcripts. Dotted AM/PM and explicitly approximate times are now recognized. A source that gives an approximate time and another that gives an exact time still require organizer review.

On the same twelve named fields, correct agreements rose from 3 to 6 and abstentions fell from 5 to 2 versus commit `e0a8d29`. Both versions detected 4 of 6 conflicts, missed 2 and produced zero false alarms. On unlabeled fragments both detected 0 conflicts, missed 6 and abstained 9 times. This is a regression replay on known notices used during development, not a fresh independent validation. Run `node tests/evaluation-replay.mjs e0a8d29` to reproduce.

## Original studio evaluation results

Each condition contains the same six changed fields and six unchanged fields. A false alarm calls an unchanged field conflicting. A miss includes any changed field for which the system did not issue a conflict, including an abstention. The separate abstention column counts all uncertain, unavailable or unextracted fields. These overlapping counts should not be summed.

| Release and input | Conflicts detected / 6 | Correct agreements / 6 | False alarms | Missed conflicts | All abstentions / 12 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original, named fields | 4 | 3 | 0 | 2 | 5 |
| Candidate, named fields | 4 | 3 | 0 | 2 | 5 |
| Original, unlabeled fragments | 0 | 3 | 0 | 6 | 9 |
| Candidate, unlabeled fragments | 0 | 3 | 0 | 6 | 9 |

In the named-field condition, both versions abstained on the old hearing room and on a changed January date given without a year. Both also abstained on three unchanged clock fields. Neither version returned an explicit agreement for a changed field. The fragment condition shows how much this comparison depends on preserving the meaning of each field at intake.

| Independent source | Scored evidence |
| --- | --- |
| [Houston First, recovery architectural services, 2017](https://www.houstonfirst.com/media/uploads/portal/room_change_notice_recovery_architectural_services_%28103117%29.pdf) | Room changed, date and approximate start unchanged |
| [Houston First, parking operations, 2019](https://www.houstonfirst.com/media/uploads/portal/room_change_notice_-_parking_operations_%28022719%29.pdf) | Room changed, date and approximate start unchanged |
| [Hellenic Geographical Society, conference programme](https://hellenic-geographical-society.com/en/conference2026/program) | HUA sessions formerly in room 3.1 moved to B.1 |
| [NIH, Advisory Committee on Research on Women's Health](https://www.govinfo.gov/content/pkg/FR-2020-03-23/html/2020-05965.htm) | Site address changed |
| [Federal Register, hearing amendment, printed page 4565](https://www.govinfo.gov/content/pkg/FR-1984-02-07/pdf/FR-1984-02-07.pdf#page=113) | Changed hearing location, unchanged hearing date and start |
| [Federal Register, SOLAS correction, public notice CM-8/919](https://www.govinfo.gov/content/pkg/FR-1985-12-23/pdf/FR-1985-12-23.pdf#page=200) | Preparation meeting changed from January 16 to January 15 |

## Public compatibility and latency

The previously shared Bengaluru guide returned the same JSON bytes before and after the studio deployment. Each measurement used one anonymous HTTPS session from the same client, three warm-up requests and twenty sequential timed GETs. The nearest-rank p95 and median describe these two short samples of this guide on December 12, 2026. The updated deployment had a higher measured p95. This sample does not isolate network effects, region load, or cold starts. [Public guide](https://eventproof-desk-9059.vercel.app/guide/8b669445-200f-432a-99f4-ff026fa3e505) · [Measurement code](../tests/evaluation-public.py)

| Deployment | Median | p95 | Maximum | Verified output |
| --- | ---: | ---: | ---: | --- |
| Pre-studio public alias | 116.88 ms | 139.63 ms | 139.65 ms | Edition 1 · OJone |
| Studio public alias | 125.36 ms | 231.39 ms | 277.39 ms | Edition 1 · OJone |

Both public responses had SHA-256 `004a4dd21098dc2a121cdb54829dbc4614b5fe8dcd651776c49e4c3c9fee1ec5`.

## Reproduce

Use Node.js 24, a Git checkout containing the baseline commit, and the pinned package dependencies.

```sh
npm ci
node tests/evaluation-replay.mjs
```

The runner writes all 48 field decisions (12 fields × two conditions × two versions) to `artifacts/evaluation/paired-results.json`. It also accepts explicit original and candidate commit hashes. The canonical input SHA-256 is `c11b9de8993d7d790a8c883c7bcb8a915d5da7d352b482c4dc56fe5a6c382b5c`. Both tested comparison implementations had code SHA-256 `a88716cf6ac8697c2617b04480258f6fb379944d1cbe9a6b4cc79709b5f96ce6` over the two evaluated modules. The unchanged results are expected for this interface and orchestration release.
