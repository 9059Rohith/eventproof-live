"""Run against an explicitly selected EventProof instance using isolated guest workspaces."""

import argparse
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor
from statistics import median
from time import perf_counter
import requests

p = argparse.ArgumentParser()
p.add_argument("base")
base = p.parse_args().base.rstrip("/")
if urlparse(base).hostname not in {"localhost", "127.0.0.1", "::1"}:
    p.error("Run fixture-based regression checks against a local instance.")
s = requests.Session()


def check(method, path, status, **kwargs):
    r = s.request(method, base + "/api/" + path, timeout=40, **kwargs)
    assert r.status_code == status, (path, status, r.status_code, r.text[:180])
    return r


def run():
    body = check("POST", "cases", 201, json={}).json()
    case = body["workspace"]
    path = "cases/" + case["id"]
    pub = "public/" + case["id"]
    headers = {"Authorization": "Bearer " + body["token"], "Origin": base}
    check("GET", path, 403)
    check("POST", path + "/review", 403, json={"revision": case["revision"]})
    assert "owner" not in check("GET", path, 200, headers=headers).json()
    check("GET", pub + "/guide", 404)

    def op(name, status=200, **data):
        return check(
            "POST",
            path + "/" + name,
            status,
            headers=headers,
            json={"revision": case["revision"], **data},
        ).json()

    report = op("review")
    assert (
        report["decision"]["action"] == "prepare"
        and report["revision"] == case["revision"]
    )
    op("review", 409, revision=case["revision"] - 1)
    case = op("propose")
    old = case["proposal"]["id"]
    case = op(
        "source",
        side="official",
        mode="paste",
        text="Event: Roundtable\nVenue: Studio East\nRoom: Lab B\nDate: 2026-12-14\nStart: 9 am IST",
    )
    op("approve", 409, proposalId=old)

    def race(_):
        return requests.post(
            base + "/api/" + path + "/propose",
            json={"revision": case["revision"]},
            headers=headers,
            timeout=40,
        ).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(race, range(2))) == [200, 409]
    case = check("GET", path, 200, headers=headers).json()
    proposal = case["proposal"]["id"]
    case = op("approve", proposalId=proposal)
    again = op("approve", proposalId=proposal)
    assert case["revision"] == again["revision"] and case["published"]["edition"] == 1
    guide = check("GET", pub + "/guide", 200).json()
    assert guide["facts"]["room"] == "Lab B" and set(guide) == {
        "id",
        "edition",
        "publishedAt",
        "facts",
    }
    cal = check("GET", pub + "/calendar.ics", 200).text
    assert "LOCATION:Studio East · Lab B" in cal and "DTSTART:20261214T033000Z" in cal
    case = op(
        "source",
        side="listing",
        mode="paste",
        text="Event: Roundtable\nVenue: Studio East",
    )
    case = op("refresh")
    assert case["listing"]["kind"] == "paste"
    case = op("propose")
    case = op("approve", proposalId=case["proposal"]["id"])
    assert case["published"]["edition"] == 2
    times = []
    for _ in range(10):
        start = perf_counter()
        check("GET", pub + "/guide", 200)
        times.append(round(1000 * (perf_counter() - start), 1))
    print(
        "PASS guest isolation, private read, unpublished output, stale approval, concurrent writes, publish retry, independent guide and ICS, revision history, second edition."
    )
    print(
        "Guide GET round trip ms; n=10, median=",
        median(times),
        "max=",
        max(times),
        "sample=",
        times,
    )


if __name__ == "__main__":
    run()
