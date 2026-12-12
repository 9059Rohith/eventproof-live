"""Verify anonymous release assets and playback, including byte-for-byte MP4 integrity."""

import hashlib
import time
from pathlib import Path
import requests
from playwright.sync_api import sync_playwright

BASE = "https://eventproof-desk-9059.vercel.app"
REPO = "9059Rohith/eventproof-live"


def main():
    repo = requests.get("https://api.github.com/repos/" + REPO, timeout=30).json()
    assert repo["private"] is False and repo["default_branch"] == "main"
    health = requests.get(BASE + "/api/health", timeout=30)
    assert health.json()["status"] == "ok"
    hosted = requests.get(BASE + "/media/eventproof-demo.mp4", timeout=30)
    hosted.raise_for_status()
    assert (
        hashlib.sha256(hosted.content).digest()
        == hashlib.sha256(
            Path("public/media/eventproof-demo.mp4").read_bytes()
        ).digest()
    )
    ranged = requests.get(hosted.url, headers={"Range": "bytes=0-63"}, timeout=30)
    assert ranged.status_code == 206 and len(ranged.content) == 64
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "/demo/")
        video = page.locator("video")
        video.evaluate("(v)=>{v.muted=true; return v.play()}")
        deadline = time.monotonic() + 15
        while video.evaluate("v=>v.currentTime") <= 1:
            assert time.monotonic() < deadline, "The video did not advance."
            time.sleep(0.1)
        duration = video.evaluate("v=>v.duration")
        assert 60 < duration < 90
        assert page.locator("track").evaluate("t=>t.readyState") == 2
        assert video.evaluate("v=>v.textTracks[0].cues.length") > 10
        assert not errors, errors
        browser.close()
    print(
        f"PASS public GitHub repo, health, byte-identical media, HTTP 206 seeking, playback, English captions and {duration:.2f}s duration."
    )


if __name__ == "__main__":
    main()
