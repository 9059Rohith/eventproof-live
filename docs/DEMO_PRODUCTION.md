# Record and verify the studio walkthrough

The underlying workflow recording was captured from the deployed production alias on December 12, 2026. It follows ten actual browser chapters in a fresh practice workspace and demonstrates all 24 specialists against the release’s real practice inputs. Its camera is a 1440 × 900 Chromium screen capture. Windows SAPI generates the English narration, FFmpeg synchronizes speech to chapter boundaries, and each spoken passage receives a timed caption. The MP4 includes an English subtitle stream. The HTML player also offers a WebVTT track for browser caption controls.

The submission cut uses Indian English narration generated with gTTS (English, co.in). The submission edit adds the on-site board, organizer announcement, Gmail Sent record and Twilio WhatsApp timeline. The five-minute master includes analytics and integration settings. Removing those final 30 seconds and applying 1.5× playback produces the three-minute judging film. The WhatsApp screen is the provider record. The Gmail screen confirms dispatch.

## Reproduce on Windows

Use the repository's Node.js 24 environment and a deployed or locally served application. Install the Python recording dependencies and Chromium. Windows needs a working SAPI voice.

```sh
python -m pip install -r tests/requirements.txt imageio-ffmpeg gTTS
python -m playwright install chromium
python scripts/record_studio.py --base https://eventproof-desk-9059.vercel.app
python scripts/record_submission.py extra render
```

The submission renderer requires authorized cropped proof images named gmail-proof.jpg, wa-body.jpg and wa-timeline.jpg in artifacts/studio-recording. Original private captures stay local.

The recorder opens the application, inspects the archived venue dispute, opens the conflict analyst and starts its real tool. It exercises the workflow presets and records the complete scenario. It checks the count of distinct role traces, inspects the observed venue claims and reads the practice guide before encoding. A failed check stops capture so that an unavailable stage is visible to the recorder. Third-party connections can remain unconfigured for these chapters. The demonstration reads their status and never sends a message.

For production verification, run the release checker after deployment. It compares the hosted MP4s and captions to their committed bytes, checks HTTP range requests, seeks in the player and checks its English cues.

```sh
python tests/release_smoke.py
```

Intermediate captures and WAV files remain in `artifacts/studio-recording/`. Publishable files are `public/media/eventproof-studio.mp4`, `studio-demo.vtt` and `studio-preview.webp`. A rehearsal can run with `--phase capture --quick-capture`. Separate `--phase audio`, `--phase capture` and `--phase render` commands support a new take without rerecording narration.

## Earlier recording

The original 63-second event-wide walkthrough remains available as its own MP4 and subtitle track. Its earlier capture script is retained for the historical release. [Original MP4](https://eventproof-desk-9059.vercel.app/media/eventproof-demo.mp4) · [Original captions](https://eventproof-desk-9059.vercel.app/media/demo.vtt)

## Production playback evidence

On December 12, 2026 the release checker fetched both generations of MP4 and caption files, plus the new preview, and matched them byte for byte against the local release. The production endpoint returned HTTP 206 and 64 bytes for a 64-byte range request. Chromium started playback, sought to 70 seconds, continued beyond 71 seconds, loaded the English captions and reported a 180.00-second duration without page errors. The studio MP4 contains 28,637,165 bytes and has SHA-256 `0cab540f7afa3039ca52954ccadffac5067308e34254cfe10012e475d5074267`. [Production player](https://eventproof-desk-9059.vercel.app/demo/)
