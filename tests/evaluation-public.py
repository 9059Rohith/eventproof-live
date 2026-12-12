"""Read one already-published Bengaluru practice guide across two deployments.

Read-only diagnostic. No guest action is recorded by a public guide GET.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import statistics
import time

import requests


def measure(base, label):
    case_id = "8b669445-200f-432a-99f4-ff026fa3e505"
    url = f"{base.rstrip('/')}/api/public/{case_id}/guide"
    samples = []
    hashes = set()
    with requests.Session() as client:
        client.headers.update({"User-Agent":"EventProof-Release-Verification/1.0"})
        for index in range(23):
            start = time.perf_counter()
            response = client.get(url, timeout=18)
            ms = (time.perf_counter()-start)*1000
            response.raise_for_status()
            data = response.json()
            assert data["facts"]["venue"] == "OJone" and data["edition"] == 1
            hashes.add(hashlib.sha256(response.content).hexdigest())
            if index >= 3:
                samples.append(round(ms,2))
    assert len(hashes)==1, "The public output changed during the sample"
    ordered = sorted(samples)
    record = {
        "label": label, "url": url, "warmups":3, "n":len(samples), "outputSha256":next(iter(hashes)),
        "p50ms": round(statistics.median(samples),2), "p95ms":ordered[math.ceil(.95*len(ordered))-1],
        "maxms": max(samples), "requestMs":samples,
    }
    return record


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("label", choices=["baseline", "candidate"])
    parser.add_argument("--base", default="https://eventproof-desk-9059.vercel.app")
    args=parser.parse_args()
    result=measure(args.base,args.label)
    root=Path(__file__).resolve().parents[1]/"artifacts"/"evaluation"
    root.mkdir(parents=True,exist_ok=True)
    (root/(args.label+"-live.json")).write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(result))
