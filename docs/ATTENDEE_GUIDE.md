# Sharing and verifying an arrival guide

[On-site hall finder and organizer announcements](ATTENDEE_ALERTS.md)


After approval, use **Open arrival guide**, **Copy attendee link**, or **Show QR**. A session-scoped URL includes the public session ID. The QR is generated on the device from the same public URL. A recipient can open the link on a phone without signing in.

The guide leads with the confirmed venue, followed by the room, entrance, building and address when supplied. **Directions** opens a map search using approved coordinates, an approved address, or the approved venue name. A venue-name search can return multiple places. Attendees can select a published session when more than one session guide exists. **I followed the old listing** repeats the approved destination and gives access to directions.

An open guide checks its published edition every eight seconds while visible and online. A higher edition displays the actual changed fields. If a connection fails, the last successful read remains on screen with its device confirmation time. Supported production browsers save the public app shell so a previously opened guide can reopen offline. Before a first visit, a connection is required. Calendar downloads and map directions require connectivity.

**Independent readback** fetches the guide and calendar separately. Compare the expected and observed values for each. A guide check covers edition, session and published facts. A calendar check parses a single event and checks UID, sequence, start, title and location. The check describes the file returned by the public calendar endpoint. It cannot establish the state of a calendar app that previously downloaded it.

## Intentional attendee actions

The guide offers an optional checkbox to attendees. An intentional directions or calendar click with consent sends an event-scoped random browser ID, an action ID, edition and optional session ID. Checking the box itself sends no usage event. Each event namespace stores its own browser ID only on the first qualifying action. The UI excludes browsers holding organizer editing access and automated browser sessions. Polling, QR rendering, opening the guide, connectivity checks and passive page loads generate no attendee-action records. Browser IDs estimate devices and do not establish attendance or arrival. Access to maps, guides and calendars is independent of giving consent.

**Recovery evidence** appears when a visitor asks for the corrected destination. The local recovery run records a random run ID, the approved edition, the check time and whether session selection is needed. It stays in the open page. The server keeps its separate independently fetched publication verification records.

## Testing

`tests/attendee-roles.test.js` exercises guide and calendar verification, session identifiers, field diffs and consent boundaries individually. `tests/attendee_browser.py` exercises QR decoding, permission boundaries, an independent mobile-size browser, arriving editions and offline behavior. Use a disposable local workspace with the built frontend for service-worker checks. Mobile emulation tests browser behavior, not a physical phone camera.

Add `--offline-reload --accessibility` to the browser command for the production build. The accessibility check runs axe-core WCAG 2.0/2.1 A and AA rules on the organizer desk, intake form, source editor, schedule import, operations, agent review, history and mobile attendee recovery. A fixture also checks the source editor’s handling of a legacy response that lacks observation timestamps. Manual assistive-technology checks and a physical-device pilot are separate acceptance activities.
