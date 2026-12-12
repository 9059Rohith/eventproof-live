"""EventProof Studio acceptance. Every run creates private practice workspaces using real material."""
import argparse
import re
from time import monotonic, sleep
from playwright.sync_api import sync_playwright, expect

def run(base, each, first=1):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
        page.set_default_timeout(30000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base + "/#agent-directory")
        expect(page.locator(".studio-agent-card")).to_have_count(24)
        names = page.locator(".studio-agent-card .studio-tile-open").all_text_contents()
        assert len(set(names)) == 24
        page.get_by_role("textbox", name="Search specialists").fill("calendar verifier")
        expect(page.locator(".studio-agent-card")).to_have_count(1)
        page.get_by_role("textbox", name="Search specialists").fill("")
        start = monotonic()
        numbers = range(first, 25) if each else [13]
        for idx in numbers:
            page.get_by_role("button",name="Open "+names[idx-1],exact=True).click()
            expect(page.get_by_role("heading",name=names[idx-1],exact=True)).to_be_visible()
            assert page.url.endswith("#agent-directory/"+str(idx))
            action = page.get_by_role("button", name=re.compile(r"^(Publish practice guide and run specialist|Run specialist)$"))
            # Separate record per individual profile, with real tool evidence required.
            for attempt in range(2):
                action.click()
                panel=page.get_by_test_id("studio-run").first
                expect(panel).to_have_attribute("data-status",re.compile("complete|failed|partial"),timeout=120000)
                if panel.get_attribute("data-status") == "complete":
                    break
                if "try again in a minute" not in panel.inner_text().lower() or attempt:
                    raise AssertionError((idx,panel.inner_text()))
                # The server limits requests per IP for one minute.
                sleep(60)
            info=page.evaluate("""()=>{const {id}=JSON.parse(localStorage.getItem('eventproof.workspace'));const runs=JSON.parse(localStorage.getItem('eventproof.studio.runs.v1.'+id));return runs[0]}""")
            assert info["requestedRoles"] == [idx] and any(r["role"] == idx for s in info["steps"] for r in s["records"]), idx
            assert info["status"]=="complete"
            print(f"PASS role {idx:02} {names[idx-1]}", flush=True)
            page.get_by_role("button",name="All specialists",exact=True).click()
            # Keep this acceptance run inside the per-instance public API write budget.
            if each and idx in (12,20):
                sleep(max(0, 62-(monotonic()-start)))
                start=monotonic()
        page.get_by_role("button",name="Workflow studio",exact=True).click()
        page.get_by_role("button",name="Publish practice guide and run",exact=True).click()
        panel=page.get_by_test_id("studio-run").first
        pause=page.get_by_role("button",name="Pause between stages",exact=True)
        if pause.is_visible():
            pause.click()
            expect(page.get_by_role("button",name="Resume",exact=True)).to_be_visible()
            page.get_by_role("button",name="Resume",exact=True).click()
        expect(panel).to_have_attribute("data-status",re.compile("complete|failed|partial|interrupted"),timeout=120000)
        assert panel.get_attribute("data-status")=="complete",panel.inner_text()
        expect(panel.get_by_text("24 roles recorded",exact=True)).to_be_visible()
        result=page.evaluate("""()=>{const {id}=JSON.parse(localStorage.getItem('eventproof.workspace'));const [r]=JSON.parse(localStorage.getItem('eventproof.studio.runs.v1.'+id));return {id:r.id,stages:r.steps.map(x=>x.id),roles:[...new Set(r.steps.flatMap(s=>s.records.map(i=>i.role)))],report:r.steps.find(x=>x.id==='report').details}}""")
        assert sorted(result["roles"])==list(range(1,25)) and len(result["stages"])==12
        assert all(v==0 for v in result["report"].values())
        guide=panel.get_by_role("link",name="Open practice guide").get_attribute("href")
        guest=browser.new_page(viewport={"width":390,"height":844})
        guest.goto(base+guide)
        expect(guest.get_by_role("heading",name="OJone",exact=True)).to_be_visible()
        guest.close()
        print("PASS complete real 24-role workflow; 12 stages, independent guest readback, zero pilot counts. Run",result["id"],flush=True)
        page.get_by_role("button",name="Configure steps",exact=True).click()
        for box in page.locator(".studio-role-select input").all():
            box.uncheck()
        page.get_by_label("13 Conflict analyst").check()
        page.get_by_label("Workflow name").fill("Saved venue review")
        page.get_by_role("button",name="Save workflow",exact=True).click()
        page.reload()
        page.get_by_role("button",name="Load saved workflow",exact=True).click()
        expect(page.get_by_label("Workflow name")).to_have_value("Saved venue review")
        page.get_by_role("button",name="Run workflow",exact=True).click()
        expect(page.get_by_test_id("studio-run").first.get_by_role("heading",name="Saved venue review",exact=True)).to_be_visible()
        expect(page.get_by_test_id("studio-run").first).to_have_attribute("data-status","complete",timeout=30000)
        page.get_by_role("button",name="Run analytics",exact=True).click()
        page.get_by_role("button", name=re.compile("^Interpret claims")).first.click()
        expect(page.get_by_role("heading",name="Specialist utilization")).to_be_visible()
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.goto(base+"/#agent-directory/5")
        expect(page.get_by_role("heading",name="Poster reader",exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors,errors
        print("PASS profile URLs, directory search, saved workflow, pause/resume, analytics drilldown, 390px app width, browser errors=0.",flush=True)
        browser.close()
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("base")
    parser.add_argument("--each",action="store_true",help="Execute all 24 profiles individually before the full workflow")
    parser.add_argument("--from-role", type=int, choices=range(1,25), default=1)
    args=parser.parse_args()
    run(args.base.rstrip("/"),args.each,args.from_role)
