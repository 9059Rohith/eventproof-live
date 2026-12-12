"""Record a real production session. Windows SAPI supplies narration; FFmpeg encodes the artifact."""

import json
import subprocess
import time
import wave
from pathlib import Path
import imageio_ffmpeg
from playwright.sync_api import sync_playwright, expect

BASE = "https://eventproof-desk-9059.vercel.app"
REPO = "https://github.com/9059Rohith/eventproof-live"
WORK = Path("artifacts/video").resolve()
MEDIA = Path("public/media").resolve()
NARRATION = [
    "Two people can register for the same event and still travel to different venues. EventProof helps the organizer catch that before anyone leaves.",
    "This archived Bengaluru example shows why. The organizer reference says OJone. An earlier listing says Zo House. Both claims keep their original source and excerpt.",
    "The coordinator drafts a correction using the organizer reference. Here are the event, venue, date, and start time. If the evidence changes before approval, this draft expires.",
    "Approval publishes a versioned arrival guide and a calendar. The verifier fetches both public outputs again. The outside listing stays flagged until its publisher changes it.",
    "An attendee opens this public guide without signing in. They can download the calendar or get directions if they followed the old listing.",
    "Extraction runs on a local English language model with explicit rules for dates and times. The application, tests, measured latency, and execution plan are available from this public repository.",
]


def voices():
    (WORK / "lines.json").write_text(json.dumps(NARRATION), encoding="utf-8")
    ps = """
Add-Type -AssemblyName System.Speech
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voice.Rate=1
$lines=Get-Content -Raw lines.json | ConvertFrom-Json
for ($i=0;$i -lt $lines.Count;$i++) {
  $file=Join-Path (Get-Location) ("scene"+$i+".wav")
  $voice.SetOutputToWaveFile($file)
  $voice.Speak($lines[$i])
  $voice.SetOutputToNull()
}
$voice.Dispose()
"""
    (WORK / "voices.ps1").write_text(ps, encoding="utf-8")
    subprocess.run(
        [
            "powershell.exe",
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            "voices.ps1",
        ],
        cwd=WORK,
        check=True,
    )


def timestamp(seconds):
    ms = round(seconds * 1000)
    return (
        f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"
    )


def record():
    WORK.mkdir(parents=True, exist_ok=True)
    MEDIA.mkdir(parents=True, exist_ok=True)
    voices()
    segments = []
    for i in range(len(NARRATION)):
        with wave.open(str(WORK / f"scene{i}.wav"), "rb") as f:
            params = f.getparams()
            segments.append(f.readframes(f.getnframes()))
    bytes_per_second = params.framerate * params.sampwidth * params.nchannels
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(
            viewport={"width": 1360, "height": 900},
            record_video_dir=str(WORK),
            record_video_size={"width": 1360, "height": 900},
            device_scale_factor=1,
        )
        page = ctx.new_page()
        begin = time.monotonic()
        page.set_default_timeout(30000)
        page.goto(BASE)
        expect(page.get_by_role("heading", name="Venue mismatch")).to_be_visible()
        # Discard login-free workspace initialization from the final recording.
        trim = time.monotonic() - begin
        cues = []

        def speak(i, act):
            start = time.monotonic() - begin - trim
            duration = len(segments[i]) / bytes_per_second
            cues.append((start, duration))
            act()
            page.wait_for_timeout(
                max(
                    200,
                    int(
                        (start + duration + 0.45 - (time.monotonic() - begin - trim))
                        * 1000
                    ),
                )
            )

        btn = lambda name: page.get_by_role("button", name=name, exact=True)
        speak(0, lambda: page.mouse.move(820, 360, steps=18))

        def evidence():
            btn("date").click()
            page.wait_for_timeout(1400)
            btn("venue").click()
            page.locator(".evidence").first.hover()

        speak(1, evidence)

        def prepare():
            btn("Prepare correction").click()
            expect(btn("Approve and publish")).to_be_enabled()
            page.locator(".proposal").scroll_into_view_if_needed()
            btn("Approve and publish").hover()

        speak(2, prepare)

        def publish():
            btn("Approve and publish").click()
            expect(
                page.locator(".checks span").filter(has_text="Verified")
            ).to_have_count(2, timeout=30000)
            page.locator(".checks").scroll_into_view_if_needed()

        speak(3, publish)

        def guest():
            guide = page.get_by_role("link", name="Open arrival guide").get_attribute(
                "href"
            )
            page.goto(BASE + guide)
            expect(page.get_by_role("heading", name="OJone")).to_be_visible()
            page.wait_for_timeout(1500)
            btn("I followed the old listing").click()
            page.get_by_role("link", name="Download calendar").hover()

        speak(4, guest)

        def repo():
            page.goto(REPO, wait_until="domcontentloaded")
            page.get_by_role(
                "link", name="Open the live app"
            ).last.scroll_into_view_if_needed()
            page.get_by_role("link", name="Open the live app").last.hover()

        speak(5, repo)
        path = page.video
        ctx.close()
        raw = path.path()
        browser.close()
    track = bytearray()
    captions = ["WEBVTT", ""]
    width = params.sampwidth * params.nchannels
    for i, (s, d) in enumerate(cues):
        position = round(s * params.framerate) * width
        track.extend(b"\0" * max(0, position - len(track)))
        track.extend(segments[i])
        sentences = [x.strip() + "." for x in NARRATION[i].split(".") if x.strip()]
        duration_per_char = d / sum(map(len, sentences))
        t = s
        for sentence in sentences:
            end = t + len(sentence) * duration_per_char
            captions.extend([timestamp(t) + " --> " + timestamp(end), sentence, ""])
            t = end
    track.extend(b"\0" * round(0.4 * params.framerate) * width)
    with wave.open(str(WORK / "narration.wav"), "wb") as f:
        f.setparams(params)
        f.writeframes(track)
    (MEDIA / "demo.vtt").write_text("\n".join(captions), encoding="utf-8")
    subprocess.run(
        [
            imageio_ffmpeg.get_ffmpeg_exe(),
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            str(trim),
            "-i",
            str(raw),
            "-i",
            str(WORK / "narration.wav"),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "libx264",
            "-crf",
            "23",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "veryfast",
            "-c:a",
            "aac",
            "-b:a",
            "96k",
            "-movflags",
            "+faststart",
            "-shortest",
            str(MEDIA / "eventproof-demo.mp4"),
        ],
        check=True,
    )
    print(
        "Recorded", round(len(track) / bytes_per_second, 1), "seconds from production."
    )


if __name__ == "__main__":
    record()
