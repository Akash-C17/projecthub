let tfMobilenetModel = null;

function softmax(scores, topK = 5) {
  const entries = Object.entries(scores);
  const maxVal = Math.max(...entries.map(([, v]) => v));
  const exps = entries.map(([label, val]) => [label, Math.exp(val - maxVal)]);
  const total = exps.reduce((s, [, v]) => s + v, 0) || 1;
  return exps
    .map(([label, v]) => ({
      label,
      confidence: Number((v / total).toFixed(4)),
      percentage: Number(((v / total) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.confidence - a.confidence)
    .slice(0, topK);
}

export function computeSobelImageData(srcImageData) {
  const { width, height, data } = srcImageData;
  const out = new ImageData(width, height);
  const gray = new Float32Array(width * height);

  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  let edgePixels = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const gx =
        -gray[idx - width - 1] + gray[idx - width + 1] -
        2 * gray[idx - 1] + 2 * gray[idx + 1] -
        gray[idx + width - 1] + gray[idx + width + 1];
      const gy =
        -gray[idx - width - 1] - 2 * gray[idx - width] - gray[idx - width + 1] +
        gray[idx + width - 1] + 2 * gray[idx + width] + gray[idx + width + 1];
      const mag = Math.min(255, Math.hypot(gx, gy));
      if (mag > 68) edgePixels++;
      const o = idx * 4;
      out.data[o] = mag * 0.45;
      out.data[o + 1] = mag * 0.85;
      out.data[o + 2] = mag;
      out.data[o + 3] = 255;
    }
  }
  return { imageData: out, edgeDensity: Number((edgePixels / Math.max(1, width * height)).toFixed(4)) };
}

export function computeLuminanceImageData(srcImageData) {
  const { width, height, data } = srcImageData;
  const out = new ImageData(width, height);
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    out.data[i] = lum;
    out.data[i + 1] = lum;
    out.data[i + 2] = lum;
    out.data[i + 3] = 255;
  }
  return out;
}

export function analyzeCanvasLocally(canvas, filename = "scene.png") {
  const started = performance.now();
  const off = document.createElement("canvas");
  const maxDim = 128;
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  off.width = Math.max(1, Math.round(canvas.width * scale));
  off.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = off.getContext("2d");
  ctx.drawImage(canvas, 0, 0, off.width, off.height);

  const imgData = ctx.getImageData(0, 0, off.width, off.height);
  const { data, width, height } = imgData;
  const totalPixels = Math.max(1, width * height);

  const bins = { r: new Array(16).fill(0), g: new Array(16).fill(0), b: new Array(16).fill(0) };
  const colorBuckets = new Map();

  let sumR = 0, sumG = 0, sumB = 0, sumLum = 0, sumLumSq = 0;
  let topBlue = 0, botGreen = 0;
  const halfY = Math.floor(height / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      sumR += r; sumG += g; sumB += b;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLum += lum;
      sumLumSq += lum * lum;

      bins.r[Math.min(15, r >> 4)]++;
      bins.g[Math.min(15, g >> 4)]++;
      bins.b[Math.min(15, b >> 4)]++;

      if (y < halfY) topBlue += (b - r) / 255;
      else botGreen += (g - b) / 255;

      const qr = (r >> 5) << 5;
      const qg = (g >> 5) << 5;
      const qb = (b >> 5) << 5;
      const hex = `#${qr.toString(16).padStart(2, "0")}${qg.toString(16).padStart(2, "0")}${qb.toString(16).padStart(2, "0")}`;
      colorBuckets.set(hex, (colorBuckets.get(hex) || 0) + 1);
    }
  }

  for (const ch of ["r", "g", "b"]) {
    bins[ch] = bins[ch].map((v) => Number((v / totalPixels).toFixed(4)));
  }

  const meanR = sumR / totalPixels;
  const meanG = sumG / totalPixels;
  const meanB = sumB / totalPixels;
  const brightness = sumLum / totalPixels / 255;
  const variance = Math.max(0, sumLumSq / totalPixels - Math.pow(sumLum / totalPixels, 2));
  const contrast = Math.min(1, Math.sqrt(variance) / 128);

  const { edgeDensity } = computeSobelImageData(imgData);
  const warmth = (meanR - meanB) / 255;
  const greenness = (meanG - (meanR + meanB) / 2) / 255;
  const blueness = (meanB - (meanR + meanG) / 2) / 255;

  const scores = {
    "Sunset / Golden Horizon": 1.2 + Math.max(0, warmth * 3.8) + (meanR > 140 ? 0.5 : 0),
    "Botanical / Forest Canopy": 1.0 + Math.max(0, greenness * 5.0) + Math.max(0, (botGreen / (totalPixels / 2)) * 1.8),
    "Coastal / Seascape": 1.0 + Math.max(0, blueness * 4.5) + Math.max(0, (topBlue / (totalPixels / 2)) * 2.0),
    "Urban Architecture / Street": 1.1 + edgeDensity * 4.2 + contrast * 1.1,
    "Night Skyline / Low-Light": 0.9 + Math.max(0, (0.35 - brightness) * 5.5) + edgeDensity * 1.4,
    "Studio Product / Geometric": 1.0 + Math.max(0, (brightness - 0.65) * 3.2) + edgeDensity * 2.0,
    "Portrait / Warm Indoor": 1.0 + Math.max(0, warmth * 2.0) + Math.max(0, (0.35 - edgeDensity) * 2.2),
    "Abstract Texture / Pattern": 1.0 + contrast * 2.4 + edgeDensity * 1.8,
  };

  const palette = Array.from(colorBuckets.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([hex, count]) => ({ hex, ratio: Number((count / totalPixels).toFixed(3)) }));

  return {
    filename,
    dimensions: { width: canvas.width, height: canvas.height, mode: "RGB" },
    metrics: {
      brightness: Number(brightness.toFixed(3)),
      contrast: Number(contrast.toFixed(3)),
      edge_density: edgeDensity,
      warmth: Number(warmth.toFixed(3)),
    },
    palette,
    histogram: bins,
    predictions: softmax(scores, 5),
    engine: "Browser Canvas CV Engine",
    inference_ms: Number((performance.now() - started).toFixed(2)),
  };
}

function loadScript(src, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    const timer = setTimeout(() => reject(new Error("CDN script load timeout")), timeoutMs);
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); reject(new Error(`Failed to load ${src}`)); };
    document.head.appendChild(script);
  });
}

export async function loadMobileNetModel() {
  if (tfMobilenetModel) return tfMobilenetModel;
  if (!window.tf) {
    await loadScript("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js");
  }
  if (!window.mobilenet) {
    await loadScript("https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js");
  }
  tfMobilenetModel = await window.mobilenet.load({ version: 2, alpha: 1.0 });
  return tfMobilenetModel;
}

export async function classifyWithMobileNet(canvas) {
  if (!tfMobilenetModel) return null;
  const started = performance.now();
  const preds = await tfMobilenetModel.classify(canvas, 5);
  return {
    predictions: preds.map((p) => ({
      label: p.className,
      confidence: Number(p.probability.toFixed(4)),
      percentage: Number((p.probability * 100).toFixed(1)),
    })),
    engine: "TensorFlow.js MobileNet v2",
    inference_ms: Number((performance.now() - started).toFixed(2)),
  };
}
