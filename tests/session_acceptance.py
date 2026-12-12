"""Real-source acceptance in an isolated practice workspace. No upstream writes or pilot data."""

import argparse
import base64
import io
import re
from urllib.parse import urlsplit, parse_qs
import zxingcpp
import requests
from PIL import Image
from playwright.sync_api import sync_playwright, expect

SOURCE = "https://sessionize.com/api/v2/svi82w6c/view/All"
EVENT_PAGE = "https://events.linuxfoundation.org/kubecon-cloudnativecon-north-america/program/schedule/"
OFFICIAL = (
    "Event: KubeCon + CloudNativeCon North America 2026\nVenue: Salt Palace Convention Center, Salt Lake City\nDate: 2026-11-09\nSource: "
    + EVENT_PAGE
)


def run(base):
    with sync_playwright() as batch:
        browser = batch.chromium.launch()
        context = browser.new_context()
        page = context.new_page()
        page.set_default_timeout(30000)
        page.goto(base)
        page.get_by_role("button", name="Sources", exact=True).click()
        page.get_by_label("Announcement text").fill(OFFICIAL)
        page.get_by_role("button", name="Save evidence").click()
        expect(page.get_by_text("Evidence saved", exact=True)).to_be_visible()
        page.get_by_role("button", name="Sessions", exact=True).click()
        page.get_by_label("Published Sessionize All JSON URL").fill(SOURCE)
        page.get_by_label(re.compile("I confirm this schedule belongs")).check()
        page.get_by_role("button", name="Import published schedule").click()
        expect(
            page.get_by_role("button", name="Refresh session schedule")
        ).to_be_enabled(timeout=45000)
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.get_by_label("Find a session").fill("1304040")
        page.get_by_label("Session to review").select_option("svi82w6c-1304040")
        expect(
            page.get_by_role("heading", name="Registration + Badge Pick-Up")
        ).to_be_visible()
        page.get_by_label("UTC offset on the session date").fill("-07:00")
        page.get_by_label("I confirm the destination for this session.").check()
        page.get_by_role("button", name="Prepare session correction").click()
        page.get_by_role("button", name="Approve session edition").click()
        expect(page.get_by_role("link", name="Open session guide")).to_be_visible()
        link = page.get_by_role("link", name="Open session guide").get_attribute("href")
        page.get_by_role("button", name="Show QR").click()
        qr = page.get_by_role("img", name="QR code for the public attendee guide")
        expect(qr).to_be_visible()
        # The canvas becomes nonempty after the lazy QR encoder resolves.
        expect(qr).to_have_attribute("width", re.compile(r"^[1-9]\d+$"))
        encoded = qr.evaluate('canvas => canvas.toDataURL("image/png").split(",")[1]')
        with Image.open(io.BytesIO(base64.b64decode(encoded))) as pixels:
            code = zxingcpp.read_barcode(pixels, formats=zxingcpp.BarcodeFormat.QRCode)
        assert code is not None, "Rendered session QR was unreadable"
        decoded = code.text
        assert decoded == base + link and list(parse_qs(urlsplit(decoded).query)) == [
            "session"
        ]
        page.get_by_role("button", name="Verify session outputs").click()
        expect(page.get_by_text("Guide: Verified · Calendar: Verified")).to_be_visible(
            timeout=45000
        )
        guest = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
        guest.goto(decoded)
        expect(
            guest.get_by_text("Registration + Badge Pick-Up", exact=True).first
        ).to_be_visible()
        assert guest.evaluate("document.documentElement.scrollWidth <= innerWidth")
        calendar = guest.get_by_role("link", name="Download calendar").get_attribute(
            "href"
        )
        downloaded = requests.get(base + calendar, timeout=30)
        downloaded.raise_for_status()
        assert (
            "DTSTART:20261108T150000Z" in downloaded.text
            and "svi82w6c-1304040@eventproof" in downloaded.text
        )
        with page.expect_response(lambda r: "/session-refresh" in r.url) as refreshed:
            page.get_by_role("button", name="Refresh session schedule").click()
        updated = refreshed.value.json()
        assert (
            updated["schedule"]["observationId"]
            != updated["schedule"]["previousObservationId"]
        )
        print(
            "PASS live Sessionize schedule, explicit event confirmation, session scope, organizer preview, one clean approval, independently verified guide and ICS, decoded QR public URL, fresh mobile browser and source re-read."
        )
        print(
            "Observed sessions:",
            len(updated["schedule"]["sessions"]),
            "rooms:",
            len(updated["schedule"]["rooms"]),
            "source:",
            SOURCE,
        )
        print(
            "Checked session:",
            updated["sessionEditions"]["svi82w6c-1304040"]["sessionTitle"],
        )
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    run(parser.parse_args().base.rstrip("/"))
