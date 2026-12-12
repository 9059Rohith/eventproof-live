# On-site directions and participant alerts

A venue pin gets someone to the building. The on-site board gives them the activity, its confirmed hall when available, and the organizer's next instruction. The event-wide guest link and QR already in circulation open the updated board. Session-specific guides keep their own room and link back to the event board. An unanswered hall question is shown explicitly.

## Publish a change

1. Open **Assistant** and type **Announce:** followed by the message, or select **Draft attendee announcement**. A new organizer can prepare, review and approve the underlying event guide in the same editor.
2. Check the venue on the approved edition. For a venue move, update the source evidence and approve the new guide first. For an indoor instruction, enter the activity and optional confirmed hall. Include an entrance, floor or landmark only when known.
3. Choose **Preview announcement**, review the text, then **Publish to attendee guide**. Reusing the same activity name updates its instruction. A new event edition requires fresh instructions. Connected, visible guides refresh approximately every eight seconds. Offline readers see the last confirmed copy.
4. Select the published announcement and a delivery channel. Paste the registration contacts that have opted in to that channel. The app deduplicates addresses in the batch. Review the count and confirm permission. Participant addresses stay out of public pages, the repository and the chat transcript. Enter contact lists in the dedicated recipient field.
5. **Send with my own account** opens a prefilled draft per recipient in Gmail, the phone’s SMS app, or WhatsApp. Press Send there. **Send to recipients** uses a configured server sender in batches of five. An accepted API request records provider acceptance. Inbox receipt, device delivery and registration require separate evidence.

## Server configuration

Use sensitive environment settings on the hosting provider. Bind sending to the **organizer’s actual workspace UUID** in `EVENTPROOF_ALERT_WORKSPACE`. An arbitrary visitor with their own editing capability cannot spend the organizer’s sender budget. `EVENTPROOF_PUBLIC_ORIGIN` supplies the public guide origin.

| Channel | Required server settings | Provider setup |
| --- | --- | --- |
| Email | `RESEND_API_KEY`, `EVENTPROOF_EMAIL_FROM` | Verify the sender domain and enable sending. [Resend email endpoint](https://resend.com/docs/api-reference/emails/send-email) |
| Gmail email | `GMAIL_SMTP_USER`, `GMAIL_SMTP_APP_PASSWORD` | Use the organizer Gmail address and an app password from an eligible Google account with 2-Step Verification. Resend takes precedence when configured. [Google setup](https://support.google.com/accounts/answer/185833) |
| SMS | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM` | Provision a sender authorized to reach the participant’s region. Use international-format recipient numbers. [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource) |
| WhatsApp | Twilio account SID and auth token, `TWILIO_WHATSAPP_FROM`, `TWILIO_WHATSAPP_CONTENT_SID` | Register the WhatsApp sender. Supply an approved template that accepts six variables in order: event, venue, activity, room, instruction, public guide URL. The sender variable holds its international number. [WhatsApp template setup](https://www.twilio.com/docs/whatsapp/tutorial/send-whatsapp-notification-messages-templates) |

The inbox search connector uses read-only Gmail OAuth. The outgoing email adapter uses a separate sender. The existing Meta inbound bot and Twilio outbound alerts are independently configured.

## Delivery evidence and limits

EventProof reserves a private receipt per approved announcement, recipient and channel before contacting a provider. The receipt key uses a workspace-specific keyed digest. Retries skip an already-reserved recipient, including after an uncertain network response. A pending or uncertain receipt calls for checking the sender dashboard before attempting a new broadcast. Keep the organizer tab open while it submits batches. Removing withdrawn participants from the registration list before each upload remains the organizer’s responsibility. Channel credentials do not establish enrollment, consent or mailbox existence.

The release ran a public-browser publication and readback on an isolated copy of the archived event. Automated contract tests exercise network failure and duplicate submissions inside the test suite. Manual sharing requires the user’s messaging account. Automated external delivery requires provisioning the above services. [Behavior checks](../tests/notices.test.js) · [Browser journey](../tests/notices_browser.py) · [Architecture with all 24 agents](../public/agent-architecture.svg)
