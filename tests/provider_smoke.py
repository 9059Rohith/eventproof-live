"""Check current listings via the actual import controls; external publishers can change."""

import sys
from playwright.sync_api import sync_playwright, expect

base = sys.argv[1].rstrip("/")
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.goto(base)
    page.get_by_role("heading", name="Venue mismatch").wait_for()
    click = lambda name: page.get_by_role("button", name=name, exact=True).click()
    click("Sources")
    for side in ("Organizer reference", "Compared listing"):
        click(side)
        click("Import URL")
        click("Import source")
        expect(page.locator(".editor .muted")).to_contain_text(
            "Evidence type: live", timeout=30000
        )
        print(
            side,
            page.get_by_label("Announcement text").input_value().replace("\n", " | "),
        )
    click("Evidence desk")
    click("Recheck sources")
    expect(page.get_by_text("Source check finished")).to_be_visible(timeout=30000)
    print(
        "After refresh:", page.locator(".findingfoot").inner_text().replace("\n", " ")
    )
    browser.close()
