"""Exercise the released browser UI. Install playwright, Pillow and Chromium first."""

import argparse
from urllib.parse import urlparse
import io
import json
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright, expect


def poster():
    im = Image.new("RGB", (1000, 300), "white")
    font = (
        ImageFont.truetype("arial.ttf", 40)
        if Path("C:/Windows/Fonts/arial.ttf").exists()
        else ImageFont.load_default(size=40)
    )
    ImageDraw.Draw(im).multiline_text(
        (30, 20),
        "Event: Maker Day\nVenue: Workshop\nRoom: Green Lab\nDate: 2026-12-14",
        font=font,
        fill="black",
        spacing=10,
    )
    out = io.BytesIO()
    im.save(out, format="PNG")
    return {"name": "sample.png", "mimeType": "image/png", "buffer": out.getvalue()}


def run(base):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1350, "height": 950})
        page = context.new_page()
        page.set_default_timeout(25000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        btn = lambda name: page.get_by_role("button", name=name, exact=True)
        page.goto(base)
        expect(page.get_by_role("heading", name="Venue mismatch")).to_be_visible()
        Path("artifacts").mkdir(exist_ok=True)
        page.screenshot(path="artifacts/desktop.png")
        btn("Confirm these names refer to the same venue").click()
        expect(page.get_by_role("heading", name="Venue verified")).to_be_visible()
        btn("Sources").click()
        btn("Read poster").click()
        page.get_by_label("Poster image").set_input_files(poster())
        try:
            expect(page.get_by_label("Review recognized text")).to_have_value(
                re.compile("Green Lab"), timeout=90000
            )
        except AssertionError:
            print(
                "OCR diagnostic",
                page.locator("[role=alert]").all_text_contents(),
                errors,
            )
            raise
        btn("Save evidence").click()
        expect(page.get_by_text("Evidence saved", exact=True)).to_be_visible()
        expect(page.locator(".editor .muted")).to_contain_text("ocr")
        btn("Compared listing").click()
        btn("Paste text").click()
        page.get_by_label("Announcement text").fill(
            "Event: Maker Day\nVenue: Workshop\nRoom: Red Lab\nDate: 2026-12-14"
        )
        btn("Save evidence").click()
        expect(page.locator(".editor .muted")).to_contain_text("paste")
        btn("Evidence desk").click()
        btn("room").click()
        expect(page.get_by_role("heading", name="Room mismatch")).to_be_visible()
        btn("Agent review").click()
        btn("Run agent review").click()
        expect(page.get_by_role("heading", name="Evidence coverage")).to_be_visible()
        expect(page.get_by_role("heading", name="Field decisions")).to_be_visible()
        expect(page.locator(".proposal")).to_contain_text("room")
        btn("Prepare correction").click()
        expect(btn("Approve and publish")).to_be_enabled()
        btn("Agent review").click()
        expect(btn("Prepare correction")).to_be_disabled()
        btn("Run review again").click()
        btn("Inspect draft").click()
        btn("Sources").click()
        page.get_by_label("Announcement text").fill(
            "Event: Maker Day\nVenue: Workshop\nRoom: Blue Lab\nDate: 2026-12-14\nStart: 9 am IST"
        )
        btn("Save evidence").click()
        expect(page.locator(".editor .muted")).to_contain_text("paste")
        btn("Evidence desk").click()
        expect(
            page.get_by_text("Evidence changed after this draft.", exact=False)
        ).to_be_visible()
        btn("Approve and publish").click()
        expect(page.get_by_role("alert")).to_contain_text("stale")
        btn("Prepare fresh correction").click()
        expect(
            page.get_by_text("Evidence changed after this draft.", exact=False)
        ).to_have_count(0)
        btn("Approve and publish").click()
        expect(
            page.locator(".checks span").filter(has_text=re.compile("^Verified$"))
        ).to_have_count(2)
        guide_url = page.get_by_role("link", name="Open arrival guide").get_attribute(
            "href"
        )
        btn("Agent review").click()
        btn("Run review again").click()
        btn("Check published outputs").click()
        expect(
            page.locator(".checks span").filter(has_text=re.compile("^Verified$"))
        ).to_have_count(2)
        guest = browser.new_context(viewport={"width": 390, "height": 844}).new_page()
        guest.goto(base + guide_url)
        expect(guest.get_by_role("heading", name="Blue Lab")).to_be_visible()
        guest.get_by_role("button", name="I followed the old listing").click()
        expect(guest.get_by_role("link", name="View on map")).to_have_attribute(
            "href", re.compile("Workshop")
        )
        with guest.expect_download() as event:
            guest.get_by_role("link", name="Download calendar").click()
        assert "DTSTART:20261214T033000Z" in Path(event.value.path()).read_text()
        with page.expect_download() as receipt_download:
            btn("Download verification receipt").click()
        receipt = json.loads(Path(receipt_download.value.path()).read_text(encoding="utf-8"))
        assert receipt["guide"]["status"] == "Verified" and receipt["calendar"]["status"] == "Verified"
        assert receipt["edition"] == 1 and "owner" not in receipt
        btn("Verify outputs").click()
        btn("Recheck sources").click()
        expect(page.get_by_text("Source check finished")).to_be_visible()
        btn("Change history").click()
        expect(page.get_by_text("Arrival guide and calendar published")).to_be_visible()
        page.reload()
        expect(page.get_by_role("link", name="Open arrival guide")).to_be_visible()
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        btn("Toggle navigation").click()
        btn("Sources").click()
        expect(page.get_by_role("heading", name="Source evidence")).to_be_visible()
        page.screenshot(path="artifacts/mobile.png", full_page=True)
        page.get_by_label("Announcement text").fill("Event: Maker Day\nVenue: Workshop")
        btn("Save evidence").click()
        expect(page.get_by_text("Evidence saved", exact=True)).to_be_visible()
        btn("Toggle navigation").click()
        btn("Agent review").click()
        btn("Run agent review").click()
        expect(page.locator(".proposal")).to_contain_text("date")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        btn("Edit sources").click()
        expect(page.get_by_role("heading", name="Source evidence")).to_be_visible()
        assert not errors, errors
        browser.close()
        print(
            "PASS desktop/mobile, OCR, source editors, alias, agent review and stale recommendations, incomplete source recovery, draft inspection, approval, published readback, attendee guide, calendar, directions, audit, history and reload."
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    base = parser.parse_args().base.rstrip("/")
    if urlparse(base).hostname not in {"localhost", "127.0.0.1", "::1"}:
        parser.error("Run fixture-based regression checks against a local instance.")
    run(base)
