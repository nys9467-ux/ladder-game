"""Python 표준 라이브러리(wave, math, struct)로 팡파레 음원(fanfare.wav)을 생성하는 스크립트."""

from __future__ import annotations

import math
import struct
import wave
from pathlib import Path


SAMPLE_RATE = 44100


def _brass_wave(freq: float, t: float) -> float:
    """트럼펫/브라스 느낌의 배음이 풍부한 파형 합성."""
    return (
        0.55 * math.sin(2.0 * math.pi * freq * t)
        + 0.25 * math.sin(2.0 * math.pi * freq * 2.0 * t)
        + 0.13 * math.sin(2.0 * math.pi * freq * 3.0 * t)
        + 0.07 * math.sin(2.0 * math.pi * freq * 4.0 * t)
    )


def _bell_wave(freq: float, t: float) -> float:
    """반짝이는 팡파레 차임벨 파형."""
    return (
        0.70 * math.sin(2.0 * math.pi * freq * t)
        + 0.20 * math.sin(2.0 * math.pi * freq * 2.0 * t)
        + 0.10 * math.sin(2.0 * math.pi * freq * 3.01 * t)
    )


def generate_fanfare_wav(output_path: Path) -> None:
    """경쾌하고 화려한 팡파레 WAV 파일을 생성합니다."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    total_duration = 2.65
    num_samples = int(SAMPLE_RATE * total_duration)
    buffer = [0.0] * num_samples

    # 팡파레 멜로디 (시작 시간, 길이, 주파수 리스트, 볼륨, 타입)
    # C5=523.25, E5=659.25, G5=783.99, C6=1046.50, E6=1318.51, G6=1567.98
    notes = [
        # 타-다-단! (빠른 아르페지오 도입부)
        (0.00, 0.14, [523.25, 261.63], 0.40, "brass"),
        (0.14, 0.14, [659.25, 329.63], 0.42, "brass"),
        (0.28, 0.14, [783.99, 392.00], 0.45, "brass"),
        # 따~안! (강세)
        (0.42, 0.26, [1046.50, 523.25, 659.25], 0.50, "brass"),
        # 짧은 반격 리듬
        (0.70, 0.14, [783.99, 392.00], 0.42, "brass"),
        # 피날레 대합창 화음 (C Major + 옥타브)
        (0.86, 1.55, [523.25, 659.25, 783.99, 1046.50], 0.52, "brass"),
        # 반짝이는 스파클 차임 아르페지오
        (0.92, 0.70, [1046.50], 0.22, "bell"),
        (1.04, 0.70, [1318.51], 0.22, "bell"),
        (1.16, 0.75, [1567.98], 0.24, "bell"),
        (1.28, 1.00, [2093.00], 0.26, "bell"),
    ]

    for start_sec, dur_sec, freqs, volume, timbre in notes:
        start_idx = int(start_sec * SAMPLE_RATE)
        end_idx = min(num_samples, int((start_sec + dur_sec) * SAMPLE_RATE))
        length = max(1, end_idx - start_idx)

        for i in range(start_idx, end_idx):
            local_t = (i - start_idx) / SAMPLE_RATE
            progress = (i - start_idx) / length

            # 부드러운 어택과 릴리즈 엔벨로프
            if timbre == "brass":
                attack = min(1.0, local_t / 0.018)
                decay = math.exp(-1.35 * local_t) if dur_sec > 0.5 else 1.0
                release = min(1.0, (dur_sec - local_t) / 0.05) if (dur_sec - local_t) < 0.05 else 1.0
                env = attack * decay * max(0.0, release)
                sample_val = sum(_brass_wave(f, local_t) for f in freqs) / len(freqs)
            else:
                attack = min(1.0, local_t / 0.008)
                decay = math.exp(-3.8 * local_t)
                env = attack * decay * (1.0 - 0.1 * progress)
                sample_val = sum(_bell_wave(f, local_t) for f in freqs) / len(freqs)

            buffer[i] += sample_val * env * volume

    # 소프트 클리핑 및 정규화
    peak = max((abs(v) for v in buffer), default=1.0)
    scale = 0.88 / peak if peak > 0 else 1.0

    with wave.open(str(output_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)  # 16-bit PCM
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for v in buffer:
            clamped = max(-1.0, min(1.0, v * scale))
            frames.extend(struct.pack("<h", int(clamped * 32767)))
        wf.writeframes(bytes(frames))


if __name__ == "__main__":
    target = Path(__file__).resolve().parent / "public" / "static" / "audio" / "fanfare.wav"
    generate_fanfare_wav(target)
    print(f"Generated fanfare audio at: {target}")
