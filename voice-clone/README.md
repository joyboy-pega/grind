# VoiceForge — Local Multi-Sample AI Voice Cloner

Local, open-source voice cloning studio powered by **Coqui XTTS-v2** and **FastAPI**. Upload **1 to 10 audio files**, normalize them automatically, save reusable voice profiles, and synthesize speech across **17 languages** with persistent output history.

## Architecture & Flow

![VoiceForge Architecture](./docs/architecture.jpg)

```mermaid
flowchart TD
    A["1. Upload 1–10 Audio Files + Name<br/>(Browser UI: index.html / app.js)"] -->|"POST /api/voices"| B["2. Validate & Normalize via ffmpeg<br/>22.05kHz, Mono, 16-bit PCM WAV"]
    B --> C["3. Save Voice Profile<br/>data/voices/<voice_id>/samples/*.wav + meta.json"]
    C --> D["4. Enter Text, Language & Speed<br/>Click Generate Cloned Audio"]
    D -->|"POST /api/clone"| E["5. Load Cached XTTS-v2 Model<br/>(CPU / MPS)"]
    E --> F["6. Extract Speaker Latents<br/>Blends all 1–10 sample WAVs"]
    F --> G["7. Generate Speech Waveform<br/>GPT-2 Tokens -> HiFi-GAN Vocoder -> .wav"]
    G --> H["8. Persist Output + history.json<br/>data/outputs/clone_*.wav"]
    H -->|"GET /api/audio/{filename}"| I["9. Play & Download WAV in Browser"]
```

## How the Model Works (Step-by-Step)

1. **Audio Preprocessing (`ffmpeg`)**
   - Accepts `.wav`, `.mp3`, `.m4a`, `.ogg`, `.flac`, `.webm`, and `.aac` (1 to 10 files per voice).
   - Converts each file to a uniform **22.05 kHz, mono, 16-bit PCM `.wav`** so the encoder receives clean, consistent audio.
2. **Zero-Shot Multi-Sample Conditioning (XTTS-v2)**
   - XTTS-v2 does not retrain or fine-tune weights on your machine.
   - Instead, `tts.tts_to_file(..., speaker_wav=sample_paths)` passes all saved `.wav` samples for a voice through its **speaker conditioning encoder** to extract:
     - **Speaker embedding** (timbre, pitch, vocal tone)
     - **GPT conditioning latents** (cadence and speaking style)
   - Supplying up to 10 diverse samples produces a richer, more stable voice representation than a single short clip.
3. **Speech Synthesis & Vocoding**
   - **Text & Language Tokenizer**: encodes the input text and target language (`en`, `hi`, `es`, `fr`, `de`, `it`, `pt`, `pl`, `tr`, `ru`, `nl`, `cs`, `ar`, `zh-cn`, `ja`, `hu`, `ko`).
   - **Autoregressive GPT-2 Transformer**: predicts discrete acoustic tokens conditioned on both the text tokens and the speaker latents.
   - **HiFi-GAN Vocoder**: decodes the acoustic latents into a `.wav` waveform, saves it to `data/outputs/`, and logs it in `data/outputs/history.json`.

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns backend status, device (`cpu`/`mps`/`cuda`), max files (`10`), and supported languages. |
| `POST` | `/api/model/preload` | Downloads (first run, ~1.8 GB) and loads XTTS-v2 weights into memory. |
| `POST` | `/api/voices` | Creates a voice profile from `name` + `1–10` uploaded audio files. |
| `GET` | `/api/voices` | Lists all saved voice profiles. |
| `DELETE` | `/api/voices/{voice_id}` | Deletes a saved voice profile and its samples. |
| `POST` | `/api/clone` | Synthesizes speech for `voice_id`, `text`, `language`, and `speed` (`0.5–2.0`). |
| `GET` | `/api/outputs` | Lists all persisted generated audio clips. |
| `DELETE` | `/api/outputs/{output_id}` | Deletes a generated audio clip and its `.wav` file. |
| `GET` | `/api/audio/{filename}` | Streams or downloads a generated `.wav` file. |

## Use in Your Project (API & Model Guide)

You can also click **Use in Project** in the top bar of the web UI to copy ready-to-run **Python**, **JavaScript**, or **cURL** code pre-filled with your selected `voice_id`.

### 1. Call VoiceForge from Another App

Make sure `./start.sh` is running on `http://localhost:8000`:

```python
import json, urllib.parse, urllib.request

data = urllib.parse.urlencode({
    "voice_id": "YOUR_VOICE_ID",
    "text": "Hello from my project!",
    "language": "en",
    "speed": "1.0",
}).encode()

req = urllib.request.Request("http://localhost:8000/api/clone", data=data, method="POST")
resp = json.loads(urllib.request.urlopen(req).read())
urllib.request.urlretrieve("http://localhost:8000" + resp["audio_url"], "output.wav")
```

### 2. Swap to Any Other AI Voice Model

All model loading and inference live in two functions in `backend/app.py`:

- `get_tts_model()` — loads `"tts_models/multilingual/multi-dataset/xtts_v2"`
- `clone_speech()` — calls `tts.tts_to_file(text=..., speaker_wav=sample_paths, ...)`

You can swap XTTS-v2 for any other Coqui model, **F5-TTS**, **Chatterbox**, **OpenVoice**, or a cloud API (like ElevenLabs) by replacing those two functions—the 1–10 file upload normalization (`/api/voices`), frontend UI, and output history will continue to work unchanged.

## Project Structure

```text
voice-clone/
├── backend/
│   └── app.py              # FastAPI server, ffmpeg normalization, XTTS-v2 inference
├── frontend/
│   ├── index.html          # UI layout + SEO/Open Graph/JSON-LD metadata
│   ├── styles.css          # Monochrome light theme
│   ├── app.js              # Uploader, voice library, synthesis & output history
│   ├── favicon.svg         # Monochrome mic icon
│   ├── manifest.webmanifest
│   └── robots.txt
├── docs/
│   └── architecture.jpg    # Pipeline architecture diagram
├── requirements.txt        # Python dependencies (pinned transformers<5.0 + coqui-tts[codec])
└── start.sh                # Creates .venv if needed and starts Uvicorn on :8000
```

## Setup & Run

Requires `python@3.11` and `ffmpeg` (on macOS: `brew install python@3.11 ffmpeg`).

```bash
cd voice-clone
./start.sh
```

Open **http://localhost:8000** in your browser. On the first generation (or when clicking **Preload AI Model**), XTTS-v2 downloads its model weights (~1.8 GB) once and caches them locally.
