"""Capture the real EventProof studio, add narration and package a three-minute release video.

Run on Windows with Playwright Chromium, imageio-ffmpeg and an installed SAPI voice.
All browser actions use a new practice browser context. No external message is sent.
"""
import argparse
import json
import re
import shutil
import subprocess
import time
import wave
from pathlib import Path
from urllib.parse import urljoin

import imageio_ffmpeg
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / "artifacts" / "studio-recording"
MEDIA = ROOT / "public" / "media"
WIDTH, HEIGHT = 1440, 900
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
CHAPTERS = [
    ("The venue question", 14, [
        "Which venue would you travel to if two listings for the same event disagreed?",
        "EventProof gives the organizer an evidence desk, and gives the attendee one approved destination."
    ]),
    ("Compare the original evidence", 17, [
        "The archived Bengaluru case preserves a real discrepancy. The organizer listed OJone. A second listing named Zo House.",
        "Each observation keeps its original words and capture date. A fresh audit can produce a different answer."
    ]),
    ("Explore the specialists", 16, [
        "Twenty-four specialists cover source collection, interpretation, publication and follow-up.",
        "In the directory, each profile describes a specific tool, the inputs it needs and the evidence it returns."
    ]),
    ("Run an individual specialist", 19, [
        "Here is the conflict analyst. Running this specialist creates an isolated practice case and compares the underlying claims.",
        "Open the resulting trace to inspect which fields conflicted, which agreed, and where a comparison needed more evidence."
    ]),
    ("Launch the full workflow", 24, [
        "Now the workflow studio combines all twenty-four roles. The complete practice run uses the archived listings, the organizer briefing, a poster and a public conference schedule.",
        "Independent stages can run together. The correction depends on the audit, and the guide and calendar checks wait for an approved practice edition."
    ]),
    ("Inspect the execution trace", 22, [
        "Every completed stage contributes its actual tool result. The trace connects a decision to the observations it used.",
        "The verifier fetches the public guide and calendar separately. A practice publication stays separate from the organizer's active workspace and from an outside publisher's page."
    ]),
    ("Ask the assistant", 19, [
        "The assistant can answer an operational question against this workspace. Ask which venue the two listings name.",
        "The reply is grounded in the saved evidence. An organizer can inspect the routed specialist work before deciding whether to change attendee instructions."
    ]),
    ("Read measured activity", 15, [
        "Run analytics summarizes the executions recorded in this browser. Completed stages and their timings can be inspected after the run.",
        "Practice activity is kept separate from evidence of an independent organizer or attendee."
    ]),
    ("Review the integration boundary", 12, [
        "The integrations area shows the available connection paths and their configuration.",
        "This practice walkthrough uses the public evidence and performs no external messaging."
    ]),
    ("Open the attendee result", 22, [
        "Follow the practice guide as an attendee. OJone is the approved destination, with directions, a calendar download and recovery for anyone who followed the old listing.",
        "One traceable decision connects the organizer's evidence to the guest's next step. You can repeat the workflow from the public EventProof desk."
    ]),
]
assert sum(n for _, n, _ in CHAPTERS) == 180


def ffmpeg(*args):
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
                    *map(str,args)], check=True)


def vtt_time(seconds):
    ms = round(seconds * 1000)
    return f"{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}"


def audio_and_captions(indian_english=False):
    lines = [sentence for _, _, sentences in CHAPTERS for sentence in sentences]
    (WORK / "sentences.json").write_text(json.dumps(lines), encoding="utf-8")
    ps = """
Add-Type -AssemblyName System.Speech
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
$z = $voice.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Name -like '*Zira*' } | Select-Object -First 1
if ($z) { $voice.SelectVoice($z.VoiceInfo.Name) }
$voice.Rate = 0
$lines = Get-Content -Raw -Encoding UTF8 sentences.json | ConvertFrom-Json
for ($i = 0; $i -lt $lines.Count; $i++) {
  $voice.SetOutputToWaveFile((Join-Path (Get-Location) ("line-" + $i + ".wav")))
  $voice.Speak($lines[$i])
  $voice.SetOutputToNull()
}
$voice.Dispose()
"""
    script = WORK / "narrate.ps1"
    script.write_text(ps, encoding="utf-8")
    if indian_english:
        from concurrent.futures import ThreadPoolExecutor
        from gtts import gTTS

        def narrate(entry):
            index, sentence = entry
            clip = WORK / f"en-IN-{index}.mp3"
            gTTS(sentence, lang="en", tld="co.in", timeout=20).save(str(clip))
            ffmpeg("-i", clip, "-ac", 1, "-ar", 22050, WORK / f"line-{index}.wav")

        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(narrate, enumerate(lines)))
    else:
        subprocess.run(["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",str(script)],
                       cwd=WORK, check=True)
    offset = 0
    index = 0
    audio = bytearray()
    captions = ["WEBVTT", ""]
    hz = 22050
    for _, duration, sentences in CHAPTERS:
        durations = []
        for j in range(len(sentences)):
            with wave.open(str(WORK / f"line-{index+j}.wav"), "rb") as file:
                durations.append(file.getnframes() / file.getframerate())
        ratio = max(0.92, sum(durations) / (duration - 1.15))
        cursor = 0.28
        chapter = bytearray()
        for j, sentence in enumerate(sentences):
            path = WORK / f"p-{index+j}.wav"
            ffmpeg("-i",WORK / f"line-{index+j}.wav","-af",f"atempo={ratio:.6f}","-ac",1,"-ar",hz,path)
            with wave.open(str(path),"rb") as file:
                data = file.readframes(file.getnframes())
            chapter.extend(b"\0" * max(0, round(cursor * hz) * 2 - len(chapter)))
            chapter.extend(data)
            end = len(chapter) / hz / 2
            captions.extend([vtt_time(offset+cursor)+" --> "+vtt_time(offset+end),sentence,""])
            cursor = end + 0.26
        assert len(chapter) <= duration * hz * 2, "Narration overlaps the next chapter"
        chapter.extend(b"\0" * (duration * hz * 2 - len(chapter)))
        audio.extend(chapter)
        index += len(sentences)
        offset += duration
    with wave.open(str(WORK / "narration.wav"), "wb") as file:
        file.setparams((1,2,hz,0,"NONE","not compressed"))
        file.writeframes(audio)
    (MEDIA / "studio-demo.vtt").write_text("\n".join(captions)+"\n",encoding="utf-8")
    print("Narration and aligned English captions prepared.", flush=True)


def capture(base, timed=True):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width":WIDTH,"height":HEIGHT},
            record_video_dir=str(WORK), record_video_size={"width":WIDTH,"height":HEIGHT},
            device_scale_factor=1)
        start = time.monotonic()
        page = context.new_page()
        page.set_default_timeout(30000)
        page.goto(base,wait_until="domcontentloaded")
        btn=lambda name:page.get_by_role("button",name=name,exact=True)
        checkpoints=[]
        guide_url = None
        scene_begin = 0
        scene_duration = 0
        def pace(fraction):
            if timed:
                target = scene_begin + scene_duration * fraction
                page.wait_for_timeout(max(0, round(1000 * (target - time.monotonic()))))
        def step(index, action):
            nonlocal scene_begin, scene_duration
            scene_begin = time.monotonic()
            scene_duration = CHAPTERS[index][1]
            chapter, _, _ = CHAPTERS[index]
            begin=time.monotonic()-start
            print("Capturing",chapter,flush=True)
            try:
                action()
            except Exception:
                page.screenshot(path=str(WORK/"capture-error.png"))
                print(page.locator("body").inner_text()[:4000],flush=True)
                raise
            pace(0.965)
            page.wait_for_timeout(300)
            checkpoints.append([begin,time.monotonic()-start])
        def view(locator):
            locator.scroll_into_view_if_needed()
            locator.hover()
        def scroll(dy):
            page.mouse.move(WIDTH-100,HEIGHT*0.7,steps=12)
            page.mouse.wheel(0,dy)
            page.wait_for_timeout(700)
        def nav(name):
            btn(name).first.click()
        def home():
            expect(btn("Check my event")).to_be_visible()
            page.mouse.move(1190,240,steps=24)
            pace(0.42)
            page.mouse.move(620,340,steps=28)
            pace(0.70)
            view(btn("Check my event"))
        def sources():
            btn("venue").click()
            view(page.locator(".evidence").first)
            pace(0.42)
            view(page.locator(".evidence").last)
            pace(0.72)
            btn("date").click()
            btn("venue").click()
        def directory():
            nav("Agent directory")
            active=page.get_by_role("button",name="Open Conflict analyst",exact=True)
            expect(active).to_be_attached()
            page.mouse.move(1130,500,steps=24)
            pace(0.28)
            scroll(430)
            pace(0.50)
            scroll(440)
            pace(0.72)
            view(active)
        def individual():
            btn("Open Conflict analyst").click()
            pace(0.28)
            btn("Run specialist").click()
            expect(page.get_by_text("Run complete",exact=True).first).to_be_visible(timeout=120000)
            self_result=page.get_by_text("Execution trace",exact=False).first
            if self_result.is_visible():
                view(self_result)
            pace(0.55)
            receipt=page.locator(".studio-inspector summary").filter(has_text="Conflict analyst").first
            receipt.click()
            view(receipt)
        def launch():
            nav("Workflow studio")
            page.get_by_text(re.compile("^Preview dependencies")).click()
            view(page.get_by_label("Workflow dependency graph").first)
            pace(0.38)
            view(btn("Publish practice guide and run"))
            pace(0.50)
            btn("Publish practice guide and run").click()
            page.wait_for_timeout(1000)
            if page.locator('[data-stage-id="audit"]').count():
                view(page.locator('[data-stage-id="audit"]').first)
            pace(0.75)
            view(page.get_by_test_id("studio-run").locator(".studio-graph"))
        def inspect():
            nonlocal guide_url
            monitor=page.get_by_test_id("studio-run")
            expect(monitor).to_have_attribute("data-status", "complete", timeout=180000)
            link=page.get_by_role("link",name="Open practice guide",exact=True).first
            expect(link).to_be_attached()
            monitor=page.get_by_test_id("studio-run")
            expect(monitor.get_by_text("24 roles recorded", exact=True)).to_be_visible()
            monitor.locator('[data-stage-id="schedule"]').click()
            view(monitor.locator(".studio-inspector"))
            pace(0.30)
            monitor.locator('[data-stage-id="verify"]').click()
            view(monitor.locator(".studio-inspector"))
            pace(0.55)
            monitor.locator(".studio-inspector summary").filter(has_text="Guide verifier").first.click()
            pace(0.82)
            guide_url=urljoin(base,link.get_attribute("href"))
            view(link)
        def assistant():
            nav("Assistant")
            box=page.get_by_role("textbox",name="Ask the event assistant")
            box.press_sequentially("Which venue do the two listings name?",delay=36)
            pace(0.28)
            btn("Send question").click()
            reply=page.get_by_role("article",name="Assistant answer").last
            expect(reply).to_contain_text("OJone",timeout=70000)
            expect(reply).to_contain_text("Zo House")
            view(reply)
            pace(0.60)
            reply.locator("summary").first.click()
            view(reply.locator("summary").first)
        def analytics():
            nav("Run analytics")
            view(page.get_by_text("Recorded specialist activity",exact=True))
            pace(0.42)
            scroll(340)
            row=page.locator(".studio-run-row").filter(has_text="All 24 specialists").first
            row.click()
            pace(0.72)
            view(page.get_by_test_id("studio-run").locator(".studio-block-head"))
        def integrations():
            nav("Integrations")
            expect(page.get_by_role("heading",name="Gmail",exact=True)).to_be_visible()
            pace(0.52)
            scroll(180)
        def attendee():
            assert guide_url
            page.goto(guide_url)
            expect(page.get_by_role("heading",name="OJone",exact=True)).to_be_visible()
            pace(0.38)
            btn("I followed the old listing").click()
            pace(0.62)
            view(page.get_by_role("link",name="Download calendar",exact=True))
        for idx,action in enumerate([home,sources,directory,individual,launch,inspect,assistant,analytics,integrations,attendee]):
            step(idx,action)
        video=page.video
        context.close()
        raw=video.path()
        browser.close()
    log={"base":base,"raw":str(raw),"checkpoints":checkpoints}
    (WORK/"capture.json").write_text(json.dumps(log,indent=2),encoding="utf-8")
    return log


def render(log):
    files=[]
    for i,((begin,end),(_,duration,_)) in enumerate(zip(log["checkpoints"],CHAPTERS,strict=True)):
        # Preserve interaction order. Trim pauses/freeze the final result briefly while it is explained.
        seconds=max(0.1,end-begin)
        speed=min(1,duration/seconds)
        filters=f"setpts={speed:.8f}*PTS,fps=25,tpad=stop_mode=clone:stop_duration={duration},trim=duration={duration},setpts=PTS-STARTPTS"
        target=WORK/f"chapter-{i:02}.mp4"
        ffmpeg("-ss",f"{begin:.4f}","-t",f"{seconds:.4f}","-i",log["raw"],"-an","-vf",filters,
               "-c:v","libx264","-pix_fmt","yuv420p","-preset","superfast","-crf","20","-g","50","-threads",3,target)
        files.append("file '"+target.name+"'")
    (WORK/"chapters.txt").write_text("\n".join(files),encoding="utf-8")
    ffmpeg("-f","concat","-safe",1,"-i",WORK/"chapters.txt","-i",WORK/"narration.wav",
           "-i",MEDIA/"studio-demo.vtt","-map","0:v:0","-map","1:a:0","-map","2:s:0",
           "-c:v","copy","-c:a","aac","-b:a","96k","-c:s","mov_text","-metadata:s:s:0","language=eng",
           "-movflags","+faststart","-t",180,WORK/"eventproof-studio.mp4")
    ffmpeg("-ss","11","-i",WORK/"eventproof-studio.mp4","-frames:v",1,"-quality",80,WORK/"studio-preview.webp")
    for name in ("eventproof-studio.mp4", "studio-preview.webp"):
        try:
            (WORK/name).replace(MEDIA/name)
        except PermissionError:
            # A local static server can keep an open handle that prevents Windows renames.
            shutil.copyfile(WORK/name, MEDIA/name)
    print("Saved the three-minute studio demo, captions and poster.",flush=True)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base",default="https://eventproof-desk-9059.vercel.app")
    parser.add_argument("--quick-capture", action="store_true", help="Exercise every journey with short reading holds.")
    parser.add_argument("--phase",choices=["audio","capture","render","all"],default="all")
    args=parser.parse_args()
    WORK.mkdir(exist_ok=True,parents=True)
    MEDIA.mkdir(exist_ok=True,parents=True)
    if args.phase in ("audio","all"):audio_and_captions()
    if args.phase in ("capture","all"):capture(args.base.rstrip("/"), timed=not args.quick_capture)
    if args.phase in ("render","all"):render(json.loads((WORK/"capture.json").read_text(encoding="utf-8")))
