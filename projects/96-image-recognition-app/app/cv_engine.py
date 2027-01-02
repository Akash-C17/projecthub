from __future__ import annotations

import io
import math
import time
from collections import Counter
from typing import Any

from PIL import Image, ImageFilter, ImageStat


def _rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    return f"#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}"


def _softmax_scores(raw_scores: dict[str, float], top_k: int = 5) -> list[dict[str, Any]]:
    max_val = max(raw_scores.values())
    exps = {k: math.exp(v - max_val) for k, v in raw_scores.items()}
    total = sum(exps.values()) or 1.0
    ranked = sorted(
        (
            {
                "label": label,
                "confidence": round(val / total, 4),
                "percentage": round((val / total) * 100.0, 1),
            }
            for label, val in exps.items()
        ),
        key=lambda item: item["confidence"],
        reverse=True,
    )
    return ranked[:top_k]


def analyze_image_bytes(image_bytes: bytes, filename: str = "upload.png") -> dict[str, Any]:
    started = time.perf_counter()
    try:
        img = Image.open(io.BytesIO(image_bytes))
        orig_width, orig_height = img.size
        orig_mode = img.mode
        rgb = img.convert("RGB")
    except Exception as exc:
        raise ValueError("Unsupported or corrupted image file.") from exc

    work = rgb.copy()
    work.thumbnail((160, 160))
    w, h = work.size

    stat = ImageStat.Stat(work)
    mean_r, mean_g, mean_b = stat.mean
    std_r, std_g, std_b = stat.stddev
    brightness = (0.299 * mean_r + 0.587 * mean_g + 0.114 * mean_b) / 255.0
    contrast = ((std_r + std_g + std_b) / 3.0) / 128.0

    # 16-bin RGB histogram normalized to [0, 1]
    hist_raw = work.histogram()
    bins = {"r": [], "g": [], "b": []}
    pixel_total = max(1, w * h)
    for idx, ch in enumerate(["r", "g", "b"]):
        offset = idx * 256
        for b_idx in range(16):
            bucket = sum(hist_raw[offset + b_idx * 16 : offset + (b_idx + 1) * 16])
            bins[ch].append(round(bucket / pixel_total, 4))

    # Dominant palette via quantized 5-color reduction
    quantized = work.quantize(colors=5, method=Image.Quantize.MEDIANCUT).convert("RGB")
    q_pixels = quantized.get_flattened_data() if hasattr(quantized, "get_flattened_data") else quantized.getdata()
    counts = Counter(q_pixels)
    palette = [
        {
            "hex": _rgb_to_hex(color),
            "ratio": round(cnt / pixel_total, 3),
        }
        for color, cnt in counts.most_common(5)
    ]

    # Edge density via FIND_EDGES convolution
    gray = work.convert("L")
    edges = gray.filter(ImageFilter.FIND_EDGES)
    e_pixels = edges.get_flattened_data() if hasattr(edges, "get_flattened_data") else edges.getdata()
    edge_data = list(e_pixels)
    edge_density = round(sum(1 for px in edge_data if px > 40) / pixel_total, 4)

    # Spatial region heuristics (top vs bottom color balance)
    top_box = work.crop((0, 0, w, max(1, h // 2)))
    bot_box = work.crop((0, h // 2, w, h))
    top_mean = ImageStat.Stat(top_box).mean
    bot_mean = ImageStat.Stat(bot_box).mean

    warmth = (mean_r - mean_b) / 255.0
    greenness = (mean_g - (mean_r + mean_b) / 2.0) / 255.0
    blueness = (mean_b - (mean_r + mean_g) / 2.0) / 255.0
    top_blue = (top_mean[2] - top_mean[0]) / 255.0
    bot_green = (bot_mean[1] - bot_mean[2]) / 255.0

    scores = {
        "Sunset / Golden Horizon": 1.2 + max(0.0, warmth * 3.8) + (0.6 if top_mean[0] > 140 else 0.0),
        "Botanical / Forest Canopy": 1.0 + max(0.0, greenness * 5.2) + max(0.0, bot_green * 2.0),
        "Coastal / Seascape": 1.0 + max(0.0, blueness * 4.5) + max(0.0, top_blue * 2.2),
        "Urban Architecture / Street": 1.1 + edge_density * 4.2 + contrast * 1.1,
        "Night Skyline / Low-Light": 0.9 + max(0.0, (0.35 - brightness) * 5.5) + edge_density * 1.4,
        "Studio Product / Geometric": 1.0 + max(0.0, (brightness - 0.65) * 3.2) + edge_density * 2.0,
        "Portrait / Warm Indoor": 1.0 + max(0.0, warmth * 2.0) + max(0.0, (0.35 - edge_density) * 2.2),
        "Abstract Texture / Pattern": 1.0 + contrast * 2.4 + edge_density * 1.8,
    }

    predictions = _softmax_scores(scores, top_k=5)
    elapsed_ms = round((time.perf_counter() - started) * 1000.0, 2)

    return {
        "filename": filename,
        "dimensions": {"width": orig_width, "height": orig_height, "mode": orig_mode},
        "metrics": {
            "brightness": round(brightness, 3),
            "contrast": round(min(1.0, contrast), 3),
            "edge_density": edge_density,
            "warmth": round(warmth, 3),
        },
        "palette": palette,
        "histogram": bins,
        "predictions": predictions,
        "engine": "FastAPI Pillow CV Analyzer",
        "inference_ms": elapsed_ms,
    }
