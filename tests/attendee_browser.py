"""Check the normal organizer/attendee flow on a production build. Uses one private practice workspace."""

import argparse
import base64
import hashlib
import re
from io import BytesIO
from pathlib import Path
from urllib.parse import urlparse

import zxingcpp
from PIL import Image
import requests
from playwright.sync_api import expect, sync_playwright
from a11y import scan_wcag


def run(base, offline_reload, accessibility):
    base = base.rstrip("/")
    with sync_playwright() as p:
        browser = p.chromium.launch()
        owner = browser.new_context(permissions=["clipboard-read", "clipboard-write"])
        page = owner.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base)
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        expect(button("Prepare correction")).to_be_enabled()
        if accessibility:
            scan_wcag(page, "organizer desk")
            for screen in [
                "Check my event",
                "Sources",
                "Sessions",
                "Operations",
                "Agent review",
                "Change history",
            ]:
                button(screen).click()
                if screen == "Operations":
                    expect(
                        page.get_by_text("Report calculation", exact=True)
                    ).to_be_visible()
                if screen == "Agent review":
                    button("Run agent review").click()
                    expect(
                        page.get_by_role("heading", name="Recommended action")
                    ).to_be_visible()
                scan_wcag(page, screen)
            button("Evidence desk").click()
        button("Prepare correction").click()
        button("Approve and publish").click()
        guide_link = page.get_by_role("link", name="Open arrival guide")
        expect(guide_link).to_be_visible()
        session = page.evaluate(
            'JSON.parse(localStorage.getItem("eventproof.workspace"))'
        )
        case_id = session["id"]
        headers = {"Authorization": "Bearer " + session["token"]}
        case_url = base + "/api/cases/" + case_id
        guide_url = base + "/guide/" + case_id
        button("Copy attendee link").click()
        assert page.evaluate("navigator.clipboard.readText()") == guide_url
        button("Show QR").click()
        qr = page.get_by_role("img", name="QR code for the public attendee guide")
        expect(qr).to_be_visible()
        expect(qr).to_have_attribute("width", re.compile(r"^[1-9]\d+$"))
        encoded = qr.evaluate('canvas=>canvas.toDataURL("image/png").split(",")[1]')
        with Image.open(BytesIO(base64.b64decode(encoded))) as image:
            code = zxingcpp.read_barcode(image, formats=zxingcpp.BarcodeFormat.QRCode)
        assert code is not None, "QR pixels could not be decoded"
        decoded = code.text
        assert decoded == guide_url and not urlparse(decoded).query
        assert requests.get(case_url, timeout=20).status_code == 403

        visitor = browser.new_context(
            viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True
        )
        guest = visitor.new_page()
        guest.on("pageerror", lambda e: errors.append(str(e)))
        writes = []
        guest.on(
            "request",
            lambda req: writes.append(req.url) if req.method == "POST" else None,
        )
        guest.goto(decoded)
        expect(guest.get_by_role("heading", name="OJone", exact=True)).to_be_visible()
        guest.get_by_role("button", name="I followed the old listing").click()
        expect(guest.get_by_role("link", name="View on map")).to_have_attribute(
            "href", re.compile("query=OJone")
        )
        assert not guest.get_by_role("checkbox").count()
        if accessibility:
            scan_wcag(guest, "attendee recovery, mobile viewport")
        with guest.expect_download() as download:
            guest.get_by_role("link", name="Download calendar").click()
        assert (
            "UID:" + case_id + "@eventproof" in Path(download.value.path()).read_text()
        )

        # This expanded venue line comes from the Bengaluru participant briefing.
        # Both editions are confined to this independently created, un-enrolled practice workspace.
        listing = "Event: Merry Shipmas\nVenue: AI House, OJone, Marathahalli\nDate: 2026-12-12\nStart: 10:00 IST"
        case = requests.get(case_url, headers=headers, timeout=30).json()

        def mutate(action, **args):
            nonlocal case
            response = requests.post(
                case_url + "/" + action,
                headers=headers,
                json={"revision": case["revision"], **args},
                timeout=30,
            )
            response.raise_for_status()
            case = response.json()

        mutate("source", mode="paste", side="official", text=listing)
        mutate("propose")
        mutate("approve", proposalId=case["proposal"]["id"])
        guest.get_by_role("button", name="Refresh guide").click()
        expect(
            guest.get_by_role("heading", name="AI House, OJone, Marathahalli")
        ).to_be_visible()
        expect(guest.get_by_text("What changed in edition 2")).to_be_visible()
        if offline_reload:
            guest.evaluate(
                '()=>Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise((_,reject)=>setTimeout(()=>reject(Error("Public shell did not install")),10000))])'
            )
        visitor.set_offline(True)
        expect(guest.get_by_role("alert")).to_contain_text("offline")
        if offline_reload:
            guest.reload()
            expect(
                guest.get_by_role("heading", name="AI House, OJone, Marathahalli")
            ).to_be_visible()
            expect(guest.get_by_role("alert")).to_contain_text("last confirmed")
        assert guest.evaluate("document.documentElement.scrollWidth<=innerWidth")
        visitor.set_offline(False)
        guest.get_by_role("button", name="Refresh guide").click()
        expect(guest.get_by_role("alert")).to_have_count(0)

        page.reload()
        button("Sources").click()
        button("Compared listing").click()
        button("Read poster").click()
        poster = Path("docs/media/eventproof-poster.png").resolve()
        # Existing project art provides genuine image input. The workspace treats the
        # recognized text as a reviewed private upload, never as an independent event listing.
        page.get_by_label("Poster image").set_input_files(poster)
        save = button("Save evidence")
        expect(save).to_be_enabled(timeout=90000)
        recognized = page.get_by_label("Review recognized text").input_value()
        assert len(recognized) > 10
        save.click()
        expect(page.get_by_text("Evidence saved", exact=True)).to_be_visible()
        case = requests.get(case_url, headers=headers, timeout=30).json()
        artifact = case["listing"]["artifact"]
        assert artifact["sha256"] == hashlib.sha256(poster.read_bytes()).hexdigest()
        assert (
            artifact["originalText"] == recognized and artifact["name"] == poster.name
        )
        assert (
            "artifact"
            not in requests.get(
                base + "/api/public/" + case_id + "/guide", timeout=20
            ).text
        )
        assert not writes, writes

        # Reproduce an old client projection that has no observation timestamps.
        # This isolated regression removes fields only in this browser's response.
        def legacy_read(route):
            response = route.fetch()
            payload = response.json()
            for side in ("official", "listing"):
                payload[side].pop("observed", None)
            route.fulfill(response=response, json=payload)

        page.route(case_url, legacy_read)
        page.reload()
        button("Sources").click()
        expect(page.locator(".editor .muted")).to_contain_text("time unavailable")
        page.unroute(case_url, legacy_read)
        assert not errors, errors
        browser.close()
    print(
        "PASS QR decoded to exact public URL, clipboard, organizer isolation, mobile-size attendee, recovery, real ICS download, edition diff, offline/reconnect, no telemetry during automation and actual poster OCR provenance."
    )
    if offline_reload:
        print(
            "PASS production service worker reopened a previously confirmed guide while offline."
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    parser.add_argument("--offline-reload", action="store_true")
    parser.add_argument("--accessibility", action="store_true")
    args = parser.parse_args()
    run(args.base, args.offline_reload, args.accessibility)
