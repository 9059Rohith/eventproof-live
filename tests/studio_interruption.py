"""Controlled local-only interruption; never intercept publisher or service requests in public acceptance."""
import argparse
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

def run(base):
    if urlsplit(base).hostname not in {"localhost","127.0.0.1","::1"}:
        raise ValueError("Choose a loopback EventProof instance for this controlled test.")
    with sync_playwright() as play:
        browser=play.chromium.launch()
        page=browser.new_page()
        page.goto(base+"/#workflow-studio")
        page.get_by_role("combobox",name="Scenario",exact=True).select_option("audit")
        page.evaluate("""()=>{
          const send=window.fetch.bind(window);
          window.fetch=(target,options)=>String(target).endsWith('/review')
            ? new Promise(()=>{}) : send(target,options);
        }""")
        page.get_by_role("button",name="Run workflow",exact=True).click()
        expect(page.get_by_test_id("studio-run").first).to_have_attribute("data-status","running")
        page.reload()
        interrupted=page.get_by_test_id("studio-run").first
        expect(interrupted).to_have_attribute("data-status","interrupted")
        page.get_by_role("button",name="Retry this stage and its prerequisites").click()
        expect(page.get_by_test_id("studio-run").first).to_have_attribute("data-status","complete")
        states=page.evaluate("""()=>{const {id}=JSON.parse(localStorage.getItem('eventproof.workspace'));return JSON.parse(localStorage.getItem('eventproof.studio.runs.v1.'+id)).map(({id,status,retryOf})=>({id,status,retryOf}))}""")
        assert states[0]["retryOf"]==states[1]["id"] and states[1]["status"]=="interrupted"
        print("PASS browser reload interrupted an outstanding practice read. Fresh retry completed with a linked run ID.")
        browser.close()
if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("base")
    run(parser.parse_args().base.rstrip("/"))
