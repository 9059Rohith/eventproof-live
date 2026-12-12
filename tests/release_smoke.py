"""Validate archived and studio recordings, subtitles, playback and public GitHub release."""
import argparse
import hashlib
from pathlib import Path
import time
import requests
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def identical(session, base, asset):
    r=session.get(base+"/"+asset, timeout=60)
    r.raise_for_status()
    assert hashlib.sha256(r.content).digest()==hashlib.sha256((PUBLIC/asset).read_bytes()).digest(), asset
    return r


def run(base, public):
    with requests.Session() as s:
        if public:
            repo=s.get("https://api.github.com/repos/9059Rohith/eventproof-live", timeout=20).json()
            assert repo["private"] is False and repo["default_branch"]=="main"
        assert s.get(base+"/api/health",timeout=20).json()["status"]=="ok"
        for asset in ("media/eventproof-demo.mp4","media/demo.vtt","media/eventproof-studio.mp4",
                      "media/studio-demo.vtt","media/studio-preview.webp"):
            identical(s,base,asset)
        if public:
            r=s.get(base+"/media/eventproof-studio.mp4",headers={"Range":"bytes=0-63"},timeout=20)
            assert r.status_code==206 and len(r.content)==64
    with sync_playwright() as p:
        b=p.chromium.launch(); page=b.new_page(); errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(base+("/demo/" if public else "/demo/index.html"))
        v=page.locator("video")
        v.evaluate("v=>{v.muted=true;return v.play()}")
        initial = time.monotonic() + 40
        while v.evaluate("v=>v.currentTime") < .5:
            assert time.monotonic() < initial, "Playback did not start."
            page.wait_for_timeout(120)
        v.evaluate("v=>{v.currentTime=70}")
        end=time.monotonic()+75
        while v.evaluate("v=>v.currentTime") < 71:
            assert time.monotonic()<end, "Seeking or playback failed"
            page.wait_for_timeout(120)
        duration=v.evaluate("v=>v.duration")
        assert 179.8 <= duration <= 180.3, duration
        assert page.locator("track").evaluate("e=>e.readyState")==2
        assert v.evaluate("v=>Array.from(v.textTracks).some(t=>t.cues && t.cues.length>=20)")
        assert not errors,errors
        b.close()
    print(f"PASS two byte-identical MP4s, captions, poster, playback, seeking and {duration:.2f}s length.")


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base",default="https://eventproof-desk-9059.vercel.app")
    parser.add_argument("--local",action="store_true")
    args=parser.parse_args()
    run(args.base.rstrip("/"),not args.local)
