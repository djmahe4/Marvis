"""Tests for Voice API endpoints: STT transcribe, TTS synthesize, and voice settings."""

import base64
from fastapi.testclient import TestClient
from marvis.main import app

client = TestClient(app)


def test_voice_settings():
    response = client.get("/api/v1/voice/settings")
    assert response.status_code == 200
    data = response.json()
    assert "stt_models" in data
    assert "tts_models" in data
    assert "supported_languages" in data
    assert len(data["stt_models"]) > 0
    assert len(data["tts_models"]) > 0


def test_voice_transcribe_base64():
    dummy_bytes = b"RIFF....WAVEfmt ...."
    b64_str = base64.b64encode(dummy_bytes).decode("utf-8")

    payload = {
        "audio_base64": b64_str,
        "mime_type": "audio/wav",
        "language": "en",
        "target_text": "Testing Marvis speech transcription.",
    }
    response = client.post("/api/v1/voice/transcribe", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert "text" in data
    assert "vocabulary_feedback" in data
    assert "pronunciation_feedback" in data
    assert len(data["vocabulary_feedback"]) > 0
    assert len(data["pronunciation_feedback"]) > 0


def test_voice_transcribe_upload_file():
    dummy_audio = b"FAKE_AUDIO_BYTES_FOR_TESTING"
    files = {"file": ("test.wav", dummy_audio, "audio/wav")}
    response = client.post("/api/v1/voice/transcribe", files=files)
    assert response.status_code == 200
    data = response.json()
    assert "text" in data
    assert "pronunciation_feedback" in data


def test_voice_synthesize():
    payload = {
        "text": "Hello, this is a test synthesis.",
        "voice_id": "en-US-Standard-A",
        "speed": 1.0,
        "include_phonemes": True,
    }
    response = client.post("/api/v1/voice/synthesize", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["text"] == payload["text"]
    assert "phonemes" in data
    assert len(data["phonemes"]) > 0
    assert data["phonemes"][0]["ipa"].startswith("/")


def test_real_wav_whisper_transcription():
    """Generates valid 16kHz mono PCM WAV bytes and tests transcription with transparency scoring."""
    import io
    import math
    import struct
    import wave

    sample_rate = 16000
    duration_s = 1.0
    num_samples = int(sample_rate * duration_s)

    buf = io.BytesIO()
    with wave.open(buf, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        # Generate 440Hz tone
        raw_frames = bytearray()
        for i in range(num_samples):
            val = int(math.sin(2 * math.pi * 440.0 * (i / sample_rate)) * 16000)
            raw_frames.extend(struct.pack("<h", val))
        wav_file.writeframes(raw_frames)

    wav_bytes = buf.getvalue()
    files = {"file": ("sine440.wav", wav_bytes, "audio/wav")}
    response = client.post("/api/v1/voice/transcribe", files=files)
    assert response.status_code == 200
    data = response.json()
    assert "text" in data
    assert "confidence" in data
    assert data["confidence"] > 0.0
    assert "model" in data
    assert "whisper" in data["model"]
    assert "pronunciation_feedback" in data

