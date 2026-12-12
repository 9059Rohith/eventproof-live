"""Rendered shell, navigation, editorial assets, reduced motion and accessibility."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from a11y import scan_wcag


def run(base, accessibility=False, screenshot=None):
    with sync_playwright() as play:
        browser = play.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1487, "height": 1058})
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base)
        expect(page.get_by_role("heading", name="Venue mismatch")).to_be_visible()
        page.evaluate("document.fonts.ready")
        page.evaluate("async ()=>{const i=new Image();i.src='/art/atlas.webp';await i.decode()}")
        if screenshot:
            page.screenshot(path=screenshot)
        page.keyboard.press("Control+k")
        expect(page.get_by_role("dialog", name="Search workspace")).to_be_visible()
        page.get_by_label("Search workspace pages").fill("Agent directory")
        page.get_by_label("Search workspace pages").press("Enter")
        cards = page.locator(".studio-agent-card")
        expect(cards).to_have_count(24)
        arts = cards.locator("img").evaluate_all("(images) => images.map(x=>x.src)")
        assert len(set(arts)) == 24
        sizes = page.evaluate("async urls=>Promise.all(urls.map(async src=>{const i=new Image();i.src=src;await i.decode();return i.naturalWidth}))", arts)
        assert min(sizes) >= 600
        if accessibility:
            for tab in ["Agent directory", "Workflow studio", "Run analytics", "Assistant", "Integrations"]:
                page.get_by_role("navigation").get_by_role("button", name=tab, exact=True).click()
                expect(page.get_by_role("heading", name=tab, exact=True).first).to_be_visible()
                selector = {"Assistant": ".ep-assistant", "Integrations": ".ep-connectors"}.get(tab, ".studio")
                page.locator(selector).first.wait_for(timeout=15000)
                scan_wcag(page, tab)
        for width in [1440, 1024, 768, 390, 360]:
            page.set_viewport_size({"width": width, "height": 844})
            for name in ["Evidence desk", "Agent directory", "Workflow studio", "Assistant", "Integrations", "Run analytics"]:
                if width <= 700:
                    page.get_by_role("button", name="Toggle navigation").click()
                    expect(page.get_by_role("dialog",name="Workspace navigation")).to_be_visible()
                page.get_by_role("navigation").get_by_role("button", name=name, exact=True).click()
                expect(page.get_by_role("heading",name=name, exact=True).first).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width,name)
        page.emulate_media(reduced_motion="reduce")
        expect(page.locator(".atlas-landscape")).to_have_css("transform", "none")
        assert not errors,errors
        print("PASS six screens at five widths, 24 distinct decoded role illustrations, keyboard search, navigation and reduced motion.")
        browser.close()


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("base")
    parser.add_argument("--accessibility",action="store_true")
    parser.add_argument("--screenshot",type=Path)
    args=parser.parse_args()
    run(args.base.rstrip("/"),args.accessibility,args.screenshot)
