"""Local AI Voice Cloning backend powered by Coqui XTTS-v2."""

from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import threading
import time
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

# Accept Coqui CPML non-commercial TOS automatically for local inference
os.environ.setdefault("COQUI_TOS_AGREED", "1")
# Allow loading XTTS-v2 checkpoints under PyTorch 2.6+
os.environ.setdefault("TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD", "1")

import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
VOICES_DIR = DATA_DIR / "voices"
OUTPUTS_DIR = DATA_DIR / "outputs"
OUTPUTS_HISTORY_FILE = OUTPUTS_DIR / "history.json"
FRONTEND_DIR = BASE_DIR / "frontend"

MAX_VOICE_FILES = 10
ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".flac", ".webm", ".aac"}
SUPPORTED_LANGUAGES = {
    "en": "English",
    "hi": "Hindi",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "it": "Italian",
    "pt": "Portuguese",
    "pl": "Polish",
    "tr": "Turkish",
    "ru": "Russian",
    "nl": "Dutch",
    "cs": "Czech",
    "ar": "Arabic",
    "zh-cn": "Chinese (Simplified)",
    "ja": "Japanese",
    "hu": "Hungarian",
    "ko": "Korean",
}

VOICES_DIR.mkdir(parents=True, exist_ok=True)
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="VoiceForge — Local AI Voice Cloner", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

_tts_lock = threading.Lock()
_tts_model = None
_tts_device = "cpu"
_model_error: Optional[str] = None


def _select_device() -> str:
    """Pick the best available compute device (MPS on Apple Silicon, CUDA, or CPU)."""
    forced = os.environ.get("VOICEFORGE_DEVICE")
    if forced:
        return forced
    if torch.cuda.is_available():
        return "cuda"
    # Note: XTTS-v2 uses some ops that fall back to CPU on MPS; CPU on Apple Silicon
    # is often faster/more stable unless PYTORCH_ENABLE_MPS_FALLBACK=1 is set.
    if torch.backends.mps.is_available() and os.environ.get("PYTORCH_ENABLE_MPS_FALLBACK") == "1":
        return "mps"
    return "cpu"


def get_tts_model():
    """Lazily load and cache the XTTS-v2 model."""
    global _tts_model, _tts_device, _model_error
    if _tts_model is not None:
        return _tts_model

    with _tts_lock:
        if _tts_model is not None:
            return _tts_model
        try:
            from TTS.api import TTS

            _tts_device = _select_device()
            model = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(_tts_device)
            _tts_model = model
            _model_error = None
            return _tts_model
        except Exception as exc:
            _model_error = str(exc)
            raise RuntimeError(f"Failed to load XTTS-v2 model: {exc}") from exc


def _convert_to_wav(src_path: Path, dst_path: Path) -> None:
    """Normalize any uploaded audio file to 22.05kHz mono 16-bit PCM WAV using ffmpeg."""
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(src_path),
        "-vn",
        "-ar",
        "22050",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        str(dst_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise HTTPException(
            status_code=400,
            detail=f"Audio conversion failed for {src_path.name}: {result.stderr[-300:]}",
        )


def _validate_and_save_samples(files: List[UploadFile], target_dir: Path) -> List[dict]:
    """Validate 1..10 uploaded audio files, convert to WAV, and return sample metadata."""
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least 1 audio file.")
    if len(files) > MAX_VOICE_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {MAX_VOICE_FILES} audio files allowed per voice clone.",
        )

    samples_dir = target_dir / "samples"
    raw_dir = target_dir / "raw"
    samples_dir.mkdir(parents=True, exist_ok=True)
    raw_dir.mkdir(parents=True, exist_ok=True)

    saved_samples = []
    for idx, upload in enumerate(files, start=1):
        orig_name = upload.filename or f"sample_{idx}.wav"
        ext = Path(orig_name).suffix.lower() or ".wav"
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file format '{ext}' for {orig_name}. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
            )

        raw_path = raw_dir / f"{idx:02d}_{Path(orig_name).name}"
        wav_name = f"sample_{idx:02d}.wav"
        wav_path = samples_dir / wav_name

        with raw_path.open("wb") as f:
            shutil.copyfileobj(upload.file, f)

        if raw_path.stat().st_size == 0:
            raise HTTPException(status_code=400, detail=f"Uploaded file '{orig_name}' is empty.")

        _convert_to_wav(raw_path, wav_path)
        saved_samples.append(
            {
                "original_name": orig_name,
                "wav_file": wav_name,
                "size_bytes": wav_path.stat().st_size,
            }
        )

    shutil.rmtree(raw_dir, ignore_errors=True)
    return saved_samples


def _load_voice_meta(voice_dir: Path) -> Optional[dict]:
    meta_path = voice_dir / "meta.json"
    if not meta_path.exists():
        return None
    return json.loads(meta_path.read_text(encoding="utf-8"))


def _load_outputs_history() -> List[dict]:
    if not OUTPUTS_HISTORY_FILE.exists():
        return []
    try:
        items = json.loads(OUTPUTS_HISTORY_FILE.read_text(encoding="utf-8"))
        return [item for item in items if (OUTPUTS_DIR / item.get("filename", "")).exists()]
    except Exception:
        return []


def _save_outputs_history(items: List[dict]) -> None:
    OUTPUTS_HISTORY_FILE.write_text(json.dumps(items, indent=2), encoding="utf-8")


@app.get("/api/health")
def health():
    """Return backend & model status."""
    return {
        "status": "ok",
        "model_loaded": _tts_model is not None,
        "device": _tts_device if _tts_model is not None else _select_device(),
        "model_error": _model_error,
        "max_files": MAX_VOICE_FILES,
        "languages": SUPPORTED_LANGUAGES,
    }


@app.post("/api/model/preload")
def preload_model():
    """Trigger loading/downloading of XTTS-v2 weights."""
    get_tts_model()
    return {"status": "loaded", "device": _tts_device}


@app.get("/api/voices")
def list_voices():
    """List all saved cloned voice profiles."""
    voices = []
    for entry in sorted(VOICES_DIR.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if entry.is_dir():
            meta = _load_voice_meta(entry)
            if meta:
                voices.append(meta)
    return {"voices": voices}


@app.post("/api/voices")
async def create_voice(
    name: str = Form(...),
    files: List[UploadFile] = File(...),
):
    """Create a cloned voice profile from 1 to 10 uploaded audio files."""
    clean_name = name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Voice name cannot be empty.")

    voice_id = f"voice_{uuid.uuid4().hex[:10]}"
    voice_dir = VOICES_DIR / voice_id
    voice_dir.mkdir(parents=True, exist_ok=True)

    try:
        samples = _validate_and_save_samples(files, voice_dir)
    except Exception:
        shutil.rmtree(voice_dir, ignore_errors=True)
        raise

    meta = {
        "id": voice_id,
        "name": clean_name,
        "sample_count": len(samples),
        "samples": samples,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    (voice_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


@app.delete("/api/voices/{voice_id}")
def delete_voice(voice_id: str):
    """Delete a saved voice profile."""
    voice_dir = VOICES_DIR / voice_id
    if not voice_dir.exists() or not voice_dir.is_dir():
        raise HTTPException(status_code=404, detail="Voice profile not found.")
    shutil.rmtree(voice_dir)
    return {"deleted": voice_id}


@app.get("/api/voices/{voice_id}/samples/{wav_file}")
def get_voice_sample(voice_id: str, wav_file: str):
    """Stream a reference audio sample belonging to a saved voice profile."""
    safe_voice = Path(voice_id).name
    safe_file = Path(wav_file).name
    sample_path = VOICES_DIR / safe_voice / "samples" / safe_file
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Voice sample not found.")
    return FileResponse(sample_path, media_type="audio/wav", filename=safe_file)


@app.get("/api/voices/{voice_id}/export")
def export_voice(voice_id: str):
    """Export a cloned voice profile as a standalone portable .zip bundle."""
    safe_voice = Path(voice_id).name
    voice_dir = VOICES_DIR / safe_voice
    meta = _load_voice_meta(voice_dir)
    if not meta:
        raise HTTPException(status_code=404, detail="Voice profile not found.")

    samples_dir = voice_dir / "samples"
    sample_files = sorted(samples_dir.glob("*.wav"))
    if not sample_files:
        raise HTTPException(status_code=400, detail="No samples found for this voice.")

    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", meta["name"]).strip("_") or safe_voice
    speak_py = f'''"""Standalone voice runner for "{meta["name"]}"."""

import os
import sys
from pathlib import Path

os.environ.setdefault("COQUI_TOS_AGREED", "1")
os.environ.setdefault("TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD", "1")

from TTS.api import TTS


def main() -> None:
    text = " ".join(sys.argv[1:]).strip() or "Hello! This is my cloned voice."
    samples = sorted(str(p) for p in (Path(__file__).parent / "samples").glob("*.wav"))
    tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to("cpu")
    tts.tts_to_file(
        text=text,
        speaker_wav=samples,
        language="en",
        file_path="output.wav",
    )
    print("Saved output.wav")


if __name__ == "__main__":
    main()
'''
    readme_txt = (
        f"VoiceForge Portable Voice Bundle: {meta['name']}\n"
        f"Samples: {len(sample_files)} WAV files\n\n"
        "Quick Start (Python 3.11):\n"
        '  pip install "coqui-tts[codec]>=0.25.0" "transformers>=4.57.0,<5.0.0" six\n'
        '  python speak.py "Hello from my cloned voice!"\n'
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.write(voice_dir / "meta.json", arcname="meta.json")
        zf.writestr("speak.py", speak_py)
        zf.writestr("README.txt", readme_txt)
        for wav in sample_files:
            zf.write(wav, arcname=f"samples/{wav.name}")
    buf.seek(0)

    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{slug}_voice.zip"'},
    )


@app.post("/api/clone")
def clone_speech(
    voice_id: str = Form(...),
    text: str = Form(...),
    language: str = Form("en"),
    speed: float = Form(1.0),
):
    """Synthesize speech in the cloned voice using all of its reference audio files."""
    clean_text = text.strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Text to speak cannot be empty.")
    if language not in SUPPORTED_LANGUAGES:
        raise HTTPException(status_code=400, detail=f"Unsupported language: {language}")
    if not (0.5 <= speed <= 2.0):
        raise HTTPException(status_code=400, detail="Speed must be between 0.5 and 2.0.")

    voice_dir = VOICES_DIR / voice_id
    meta = _load_voice_meta(voice_dir)
    if not meta:
        raise HTTPException(status_code=404, detail="Voice profile not found.")

    sample_paths = [
        str(voice_dir / "samples" / s["wav_file"])
        for s in meta["samples"]
        if (voice_dir / "samples" / s["wav_file"]).exists()
    ]
    if not sample_paths:
        raise HTTPException(status_code=400, detail="No valid audio samples found for this voice.")

    out_filename = f"clone_{uuid.uuid4().hex[:10]}.wav"
    out_path = OUTPUTS_DIR / out_filename

    tts = get_tts_model()
    started = time.perf_counter()
    try:
        with _tts_lock:
            tts.tts_to_file(
                text=clean_text,
                speaker_wav=sample_paths,
                language=language,
                speed=speed,
                file_path=str(out_path),
            )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Speech synthesis failed: {exc}") from exc
    elapsed_sec = round(time.perf_counter() - started, 1)

    record = {
        "id": out_filename.replace(".wav", ""),
        "filename": out_filename,
        "audio_url": f"/api/audio/{out_filename}",
        "voice_id": voice_id,
        "voice_name": meta["name"],
        "samples_used": len(sample_paths),
        "language": language,
        "text": clean_text,
        "generation_sec": elapsed_sec,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    history = _load_outputs_history()
    history.insert(0, record)
    _save_outputs_history(history)
    return record


@app.get("/api/outputs")
def list_outputs():
    """List all saved generated audio clips."""
    return {"outputs": _load_outputs_history()}


@app.delete("/api/outputs/{output_id}")
def delete_output(output_id: str):
    """Delete a saved generated audio clip."""
    history = _load_outputs_history()
    remaining = [item for item in history if item.get("id") != output_id]
    if len(remaining) == len(history):
        raise HTTPException(status_code=404, detail="Generated audio not found.")
    for item in history:
        if item.get("id") == output_id:
            wav_path = OUTPUTS_DIR / item["filename"]
            if wav_path.exists():
                wav_path.unlink()
    _save_outputs_history(remaining)
    return {"deleted": output_id}


@app.get("/api/audio/{filename}")
def get_audio(filename: str):
    """Serve a generated cloned audio WAV file."""
    safe_name = Path(filename).name
    file_path = OUTPUTS_DIR / safe_name
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Audio file not found.")
    return FileResponse(file_path, media_type="audio/wav", filename=safe_name)


# Serve frontend static files
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
