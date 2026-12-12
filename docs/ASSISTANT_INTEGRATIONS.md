# Assistant and connectors

The **Assistant** opens in the organizer workspace. Ask “Which venue do the two listings name?” to compare the saved claims. Each answer identifies its method, the workspace revision on the response, and the executed tools. Expand the trace for role names and execution times. New conversations, conversation selection, regeneration, copy and deletion are available in the same view.

## What the assistant can execute

| Request | Tool and authority |
| --- | --- |
| Compare venues, opening times, evidence or pending issues | Runs the existing source review and audit against the current organizer workspace. Returns actual source records, differences and unresolved questions. A fresh publisher read is available in the desk. |
| Inspect a guide, calendar or workshop | Reads the approved edition, any stored verification receipt, or the published session index. A separate organizer approval is required for publication. |
| Count eligible pilot actions | Runs the private pilot report against the retained event-scoped audit, proof and action ledgers. |
| Start a practice workflow | The assistant offers **Run practice audit**, which uses the same runner as Workflow studio. It runs in a separate workspace and exposes its completion status. |
| Search an authorized inbox | Type `Gmail: subject:venue newer_than:7d`. Retrieves up to five matching messages using the read-only Gmail API. Snippets and explicit Gmail searches stay out of persisted chat history and hosted model requests. |

The local router recognizes event-operations intents and follows the previous topic for short follow-ups. Grounded answers use the current workspace whenever you ask or regenerate. With **Compose with OpenAI**, a less explicit question can be routed to a read-only tool by the model. For the answer, the model selects relevant evidence passages through a constrained schema. Streaming releases the original tool text for each selected passage. A conflicting pair of venue observations stays together, verbatim. The local answer remains available when a provider request fails or the daily budget is exhausted.

The browser retains up to 12 conversations with up to 40 messages apiece, scoped to this workspace’s ID. A conversation can be deleted directly. The organizer’s private API capability is required on every chat, mailbox and connector-status call. The public attendee guide never receives this history.

## OpenAI

Set `OPENAI_API_KEY` as a sensitive server variable. The default model is `gpt-4.1-mini`. `EVENTPROOF_OPENAI_MODEL` can select another Responses-compatible model with streaming. The user explicitly selects hosted composition. The request contains the question and bounded findings and sets `store: false`. Public routes expose neither the key nor model access. The app’s unauthenticated entry point can create an organizer workspace, so a conditional private-store counter caps hosted calls across **all** workspaces at 50 attempts per UTC day. Set `EVENTPROOF_MODEL_DAILY_LIMIT` to change that limit or use 0 to disable hosted requests. Provider billing and retention policies apply. [OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create)

## Gmail

1. Enable the Gmail API in a Google Cloud project, configure the consent screen and create a Web Application OAuth client. Configure test users or complete the Google review required for the deployment.
2. Register the **exact** callback `https://eventproof-desk-9059.vercel.app/api/integrations/gmail/callback`, or use your own HTTPS host. Local development also accepts an explicit loopback HTTP callback with that path.
3. Set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REDIRECT_URI` and `EVENTPROOF_TOKEN_KEY` on the server. Generate the last value as 32 cryptographically random bytes represented by 64 hex characters. Keep it stable while refresh grants exist.
4. In **Integrations**, choose **Connect Gmail**. The authorization uses the read-only Gmail scope, PKCE, an expiring state record and a same-browser HttpOnly callback cookie. Only an encrypted, workspace-bound refresh grant is retained in the separate private connector store.
5. Search in the connector or Assistant. The server returns subject, sender, date and snippet for each match. **Prepare local reply** creates editable text referencing the selected email and any published guide. Copy the draft for review in your own mail client. **Disconnect Gmail** requests revocation and clears the stored grant. The connector requests only read permission.

Provider registration and actual Google consent are necessary for live mailbox use. Automated tests exercise a controlled OAuth exchange and mailbox response. [Google server-side OAuth](https://developers.google.com/identity/protocols/oauth2/web-server) · [Gmail search API](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list)

## WhatsApp

Configure a Meta developer app with a registered WhatsApp Business number, messaging permissions, a system-user access token and the app secret. Register `https://eventproof-desk-9059.vercel.app/api/integrations/whatsapp` for subscription verification and subscribe the app to inbound message events. Supply all the following server variables.

| Variable | Purpose |
| --- | --- |
| `WHATSAPP_APP_SECRET` | Verifies Meta’s SHA-256 signature over the original request bytes. |
| `WHATSAPP_VERIFY_TOKEN` | Operator-chosen secret matched during the initial subscription handshake. |
| `WHATSAPP_ACCESS_TOKEN` | System-user token for the official Cloud API. |
| `WHATSAPP_PHONE_NUMBER_ID` | Filters incoming records and identifies the sending business number. |
| `WHATSAPP_GRAPH_VERSION` | Supported Graph version on the registered app, in `vNN.N` format. |
| `EVENTPROOF_WA_WORKSPACE` | Workspace UUID of the organizer who authorized this number for their event. |
| `EVENTPROOF_PUBLIC_ORIGIN` | Production HTTPS origin for public links, with no trailing slash. Defaults to the current EventProof deployment. |

The adapter answers a genuine incoming text about the current public venue, directions, start or calendar details with an approved fact and stable guide URL. It uses only the bound workspace’s public edition, filters the business phone-number ID and accepts in-window messages. The private receipt key is derived from the business number and Meta message ID. Repeated deliveries skip completed claims. A rate-limited response can be retried. Unknown delivery outcomes are held to avoid duplicate replies.

Meta registration, a permitted sender and a signed inbound message are needed for a live exchange. The test transport never contacts a phone. [WhatsApp webhook setup](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/overview) · [Cloud API message endpoint](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-phone-number/message-api)

## Verification

On December 12, 2026, the public deployment passed the hosted browser suite below. A fresh practice workspace returned both archived venue values, OJone and Zo House, through a real OpenAI Responses stream. The browser opened the role trace, regenerated an answer, restored conversation history, started a new conversation and ran an isolated practice audit. The organizer workspace revision stayed unchanged. A second real model request interpreted a question about two map pins as an evidence audit and returned both source values. The production connector-status endpoint, accessed with the organizer capability, showed OpenAI configured and Gmail and WhatsApp awaiting setup.

```sh
node --test tests/assistant.test.js tests/connectors.test.js
python tests/assistant_acceptance.py http://127.0.0.1:4173
python tests/assistant_acceptance.py https://eventproof-desk-9059.vercel.app --hosted
```

The hosted flag makes a real provider request using the documented historical event in an isolated practice workspace. The browser suite checks authentication, both venue claims, role trace, conversation history, regeneration, an isolated practice run, and mobile layout. Provider-token, retry, encryption, callback and streaming fault cases use controlled inputs only inside tests.
