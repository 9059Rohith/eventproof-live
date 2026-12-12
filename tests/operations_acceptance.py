"""Practice-only acceptance using archived and current real Shipmas sources."""

import json
import sys
import requests
from playwright.sync_api import sync_playwright, expect


def run(base):
    base = base.rstrip("/")
    session = requests.Session()
    opened = session.post(base + "/api/cases", json={}, timeout=30)
    opened.raise_for_status()
    case = opened.json()["workspace"]
    session.headers["Authorization"] = "Bearer " + opened.json()["token"]
    root = base + "/api/cases/" + case["id"]
    public = base + "/api/public/" + case["id"]

    def mutate(name, **body):
        nonlocal case
        r = session.post(
            root + "/" + name, json={"revision": case["revision"], **body}, timeout=40
        )
        if r.status_code != 200:
            raise RuntimeError((name, r.status_code, r.text[:200]))
        case = r.json()

    def report():
        r = session.get(root + "/report", timeout=30)
        r.raise_for_status()
        return r.json()

    assert all(v == 0 for v in report()["counts"].values())
    assert requests.get(public + "/summary", timeout=20).status_code == 404
    mutate("propose")
    mutate("approve", proposalId=case["proposal"]["id"])
    mutate("op-verify")
    proof = case["operations"]["proofs"][-1]
    for output in ("guide", "calendar"):
        assert proof[output]["status"] == "Verified", (output, proof[output])
        assert all(f["match"] for f in proof[output]["fields"])
        print(output, [(f["field"], f["observed"]) for f in proof[output]["fields"]])
    mutate("op-handoff")
    assert case["operations"]["handoff"]["state"] == "Draft"
    # Re-read the real publisher. Contact is never claimed or sent during acceptance.
    mutate("op-recheck")
    print("External read", case["operations"]["handoff"]["check"]["result"])
    mutate("refresh")
    audit = case["audits"][-1]
    assert audit["purpose"] == "practice"
    mutate("op-share", auditId=audit["id"], enable=True)
    summary = requests.get(public + "/summary", timeout=20).json()
    assert set(summary) == {
        "auditId",
        "checkedAt",
        "sharedAt",
        "revision",
        "status",
        "counts",
        "elapsedMs",
    }
    assert summary["auditId"] == audit["id"]
    assert summary["status"] == audit["status"]
    if audit["status"] == "consistent":
        assert not any(summary["counts"].values())
    with sync_playwright() as p:
        browser = p.chromium.launch()
        organizer = browser.new_page(viewport={"width": 1360, "height": 900})
        stored = json.dumps({"id": case["id"], "token": opened.json()["token"]})
        organizer.add_init_script(
            "localStorage.setItem('eventproof.workspace'," + json.dumps(stored) + ")"
        )
        organizer.goto(base)
        organizer.get_by_role("button", name="Operations", exact=True).click()
        expect(organizer.get_by_role("heading", name="Pilot evidence")).to_be_visible()
        expect(
            organizer.get_by_text("Awaiting independent organizer pilot.", exact=False)
        ).to_be_visible()
        expect(
            organizer.get_by_role("link", name="Open shared summary")
        ).to_be_visible()
        check = organizer.get_by_role("button", name="Record public verification")
        check.click()
        expect(
            organizer.get_by_text("Public output check recorded", exact=True)
        ).to_be_visible()
        organizer.get_by_text("Published ICS file · Verified", exact=True).click()
        expect(organizer.get_by_text("DTSTART", exact=True)).to_be_visible()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(base + "/summary/" + case["id"])
        expect(page.get_by_role("heading", name="Audit summary")).to_be_visible()
        expect(page.get_by_text(audit["id"], exact=False)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        browser.close()
    current = session.get(root, timeout=30)
    current.raise_for_status()
    case = current.json()
    mutate("op-share", enable=False)
    assert requests.get(public + "/summary", timeout=20).status_code == 404
    assert all(v == 0 for v in report()["counts"].values())
    print(
        "PASS private pilot zeros, recorded guide and ICS, handoff draft and independent read, audit snapshot, anonymous mobile summary, revocation, practice isolation."
    )


if __name__ == "__main__":
    run(sys.argv[1])
