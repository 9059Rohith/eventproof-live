# System architecture

The browser creates a private organizer workspace on demand. A random organizer token lives in the browser, and only its digest reaches persistence. Guests receive an opaque case identifier and a restricted publication projection. Sources and audits are private.

Scout ingests supported HTTPS event listings or labeled text, optionally transcribed from an image. An embedded English NLP model and deterministic field parsers find excerpts. The verifier compares event identity, organization-confirmed aliases and equivalent activity labels. Coordinator binds a publication proposal to a revision. Approval writes the guide and calendar inputs atomically. An independent read of each published output and refreshed source evidence drives the verification report. External sites are read-only.

One JSON document per workspace uses SQLite transactions locally and conditional private Blob writes in production. A bounded document size and history window cap storage per case. API clients must retain their current revision and handle HTTP 409 by reading again. Source import never forwards credentials or follows links outside an explicit host allowlist.
