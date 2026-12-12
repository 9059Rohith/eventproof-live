"""Real archived event and actual tools. Optional hosted composition requires a configured key."""
import argparse
import re
from playwright.sync_api import expect, sync_playwright
import requests


def run(base, hosted):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
        page = ctx.new_page()
        exceptions = []
        page.on("pageerror", lambda err: exceptions.append(str(err)))
        page.goto(base + "/#assistant")
        question = page.get_by_role("textbox", name="Ask the event assistant")
        question.wait_for(timeout=30000)
        session = page.evaluate("JSON.parse(localStorage.getItem('eventproof.workspace'))")
        private = base + "/api/cases/" + session["id"]
        assert requests.get(private + "/integrations", timeout=20).status_code == 403
        assert requests.post(private + "/assistant", json={"question": "Which venue?"}, timeout=20).status_code == 403
        auth = {"Authorization": "Bearer " + session["token"]}
        original = requests.get(private, headers=auth, timeout=20).json()
        question.fill("Which venue do the two listings name?")
        page.get_by_role("button", name="Send question").click()
        answer = page.get_by_role("article", name="Assistant answer")
        expect(answer).to_contain_text("OJone", timeout=30000)
        expect(answer).to_contain_text("Zo House")
        answer.locator("summary").click()
        expect(answer).to_contain_text("Venue resolver")
        page.reload()
        expect(answer).to_contain_text("Zo House")
        page.get_by_role("button", name="Regenerate").click()
        expect(answer).to_contain_text("OJone", timeout=20000)
        page.get_by_role("button", name="New chat").click()
        expect(page.get_by_role("heading", name="Ask about your event")).to_be_visible()
        page.get_by_role("button", name="Start a practice audit workflow").click()
        page.get_by_role("button", name="Run practice audit").click()
        expect(page.locator(".ep-practice")).to_contain_text("Practice audit · complete", timeout=45000)
        if hosted:
            page.get_by_role("checkbox", name="Compose with OpenAI").check()
            question.fill("What venue is recorded in the historical organizer and compared observations?")
            page.get_by_role("button", name="Send question").click()
            last = answer.last
            expect(last).to_contain_text("OpenAI", timeout=35000)
            expect(last).to_contain_text("OJone")
            expect(last).to_contain_text(re.compile(r"Zo\s*House", re.I))
            print("PASS real OpenAI Responses composition from archived Bengaluru tool results")
        latest = requests.get(private, headers=auth, timeout=20).json()
        assert latest["revision"] == original["revision"] and latest["published"] == original["published"]
        page.goto(base + "/#integrations")
        for title in ("Gmail", "WhatsApp", "OpenAI"):
            expect(page.get_by_role("heading", name=title, exact=True)).to_be_visible()
        page.set_viewport_size({"width": 390, "height": 844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.goto(base + "/#assistant")
        expect(question).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not exceptions, exceptions
        b.close()
        print("PASS private routes, source-grounded answer and trace, persisted history, regeneration, new thread, real practice workflow, isolated workspace, mobile assistant and connector configuration cards")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("base")
    parser.add_argument("--hosted", action="store_true")
    args = parser.parse_args()
    run(args.base.rstrip("/"), args.hosted)
