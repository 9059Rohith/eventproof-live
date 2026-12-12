# Risks

|Risk|Mitigation|Verification|
|---|---|---|
|Remote listings change or block requests|Label snapshots, support pasted evidence, retain observations|Refresh and verify timestamps|
|Two editors race|Revision plus atomic compare-and-swap|Competing update test|
|Wrong certainty|Role-aware fields and explicit unknowns|Negative fixtures|
|Sensitive organizer state becomes public|Separate projections, random editor capability|Anonymous route tests|
|OCR downloads and source latency|Lazy OCR and bounded imports; local inference|Production timing and OCR smoke|
|Award or outside usage is unverifiable|Report product verification only|Review final report|
