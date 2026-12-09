# Voice Clone (XTTS-v2)

Local voice cloning web app using Coqui XTTS-v2. Upload 1 to 10 audio files (`.wav`, `.mp3`, `.m4a`, `.ogg`, `.flac`, `.webm`, `.aac`) to create a voice profile and synthesize speech in 17 languages.

## Setup & Run

Requires `python@3.11` and `ffmpeg`.

```bash
./start.sh
```

Open `http://localhost:8000`. The first generation downloads the XTTS-v2 model weights (~1.8 GB) and caches them locally.
