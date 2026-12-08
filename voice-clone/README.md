# VoiceForge — Local AI Voice Cloner

A local, free, open-source AI voice cloning web app powered by **Coqui XTTS-v2**. Upload **1 to 10 audio files** (`.wav`, `.mp3`, `.m4a`, `.ogg`, `.flac`, `.webm`, `.aac`), create a cloned voice profile, and generate natural speech in 17 languages.

## Run

```bash
chmod +x start.sh
./start.sh
```

Then open **http://localhost:8000** in your browser.

> **Note:** On the first voice generation (or when clicking **Preload AI Model**), XTTS-v2 downloads its model weights (~1.8 GB) once and caches them locally.
