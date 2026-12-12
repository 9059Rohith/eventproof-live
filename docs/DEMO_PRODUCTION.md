# Reproduce the recording

On Windows with a working SAPI voice, install the testing requirements and `imageio-ffmpeg` in Python. Run `python scripts/record_demo.py` from the project root. The script opens the production site, creates an isolated workspace, uses its real publish operation, opens its attendee guide and continues to the public GitHub repository. Browser capture and WAV intermediates stay in ignored `artifacts/video/`. The publishable MP4 and WebVTT caption file are written under `public/media/`. Browser recording and synthetic narration are synchronized by the scene timestamps.
