"""Exercise public event metadata and a user-supplied announcement in an isolated practice workspace."""

import argparse
from playwright.sync_api import sync_playwright, expect

OFFICIAL = "https://luma.com/t1bhjc0d"
LISTING = "https://palaner.com/events/luma-a41a412588"
# Verbatim arrival instruction from the Bengaluru organizer briefing supplied for this project.
ANNOUNCEMENT = "📍 *Venue:* AI House, OJone, Marathahalli"


def check(base):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base)
        button = lambda name: page.get_by_role("button", name=name, exact=True)
        expect(page.get_by_text("Archived observations", exact=False)).to_be_visible()
        button("Check my event").click()
        page.get_by_label("Organizer URL").fill(OFFICIAL)
        page.get_by_label("Compared URL").fill(LISTING)
        button("Check these sources").click()
        expect(
            page.get_by_role(
                "heading", name="No conflict found in the checked sources."
            )
        ).to_be_visible(timeout=45000)
        assert page.get_by_text("OJone", exact=True).count() >= 2
        # Real briefing excerpt deliberately lacks an event title: uncertainty is expected.
        button("Check my event").click()
        page.get_by_label("Organizer URL").fill(OFFICIAL)
        page.get_by_label("Input type").nth(1).select_option("paste")
        page.get_by_label("Compared text").fill(ANNOUNCEMENT)
        button("Check these sources").click()
        expect(
            page.get_by_text(
                "Do these records describe the same event and edition?", exact=False
            )
        ).to_be_visible(timeout=45000)
        expect(page.get_by_text(ANNOUNCEMENT, exact=True)).to_be_visible()
        expect(
            page.get_by_role("heading", name="AI House, OJone, Marathahalli")
        ).to_be_visible()
        assert not errors, errors
        print(
            "PASS real live pair agreed; archived dates labeled; genuine announcement kept exact original line; incomplete event identity requested clarification."
        )
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    check(parser.parse_args().base.rstrip("/"))
