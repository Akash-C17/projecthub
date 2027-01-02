import {
  analyzeCanvasLocally,
  classifyWithMobileNet,
  computeLuminanceImageData,
  computeSobelImageData,
  loadMobileNetModel,
} from "./cv_local.js";

const HISTORY_STORAGE_KEY = "visionlens_history_v1";

const state = {
  apiAvailable: false,
  mobilenetReady: false,
  viewMode: "original",
  showGrid: false,
  sourceCanvas: document.createElement("canvas"),
  currentFilename: "alpine-sunset.png",
  lastResult: null,
  history: [],
  webcamStream: null,
};

function escapeHtml(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function toast(msg) {
  const host = document.getElementById("toast-host");
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent = msg;
  host.appendChild(node);
  setTimeout(() => node.remove(), 3000);
}

function buildSampleScenes() {
  const makeScene = (id, title, drawFn) => {
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 300;
    drawFn(c.getContext("2d"), 480, 300);
    return { id, title, dataUrl: c.toDataURL("image/png") };
  };

  return [
    makeScene("alpine-sunset.png", "Golden Sunset", (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#1e1b4b");
      grad.addColorStop(0.52, "#ea580c");
      grad.addColorStop(1, "#facc15");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(w * 0.52, h * 0.54, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#29140a";
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.68);
      ctx.lineTo(w * 0.3, h * 0.5);
      ctx.lineTo(w * 0.62, h * 0.66);
      ctx.lineTo(w * 0.85, h * 0.46);
      ctx.lineTo(w, h * 0.64);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
    }),
    makeScene("botanical-forest.png", "Forest Canopy", (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, "#064e3b");
      grad.addColorStop(1, "#22c55e");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 2 === 0 ? "rgba(16,185,129,0.55)" : "rgba(5,46,22,0.45)";
        ctx.beginPath();
        ctx.ellipse((i * 53) % w, (i * 37) % h, 44, 18, (i * 0.5) % Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    makeScene("cyber-skyline.png", "Night Skyline", (ctx, w, h) => {
      ctx.fillStyle = "#050816";
      ctx.fillRect(0, 0, w, h);
      const buildings = [48, 86, 62, 118, 72, 145, 90, 128, 65];
      buildings.forEach((bh, idx) => {
        const bx = idx * 54;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(bx, h - bh * 1.6, 46, bh * 1.6);
        for (let wy = h - bh * 1.5; wy < h - 14; wy += 16) {
          for (let wx = bx + 8; wx < bx + 38; wx += 14) {
            if ((wx + wy + idx) % 3 !== 0) {
              ctx.fillStyle = (wx + idx) % 2 === 0 ? "#38bdf8" : "#f59e0b";
              ctx.fillRect(wx, wy, 7, 8);
            }
          }
        }
      });
    }),
    makeScene("coastal-bay.png", "Coastal Ocean", (ctx, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sky.addColorStop(0, "#0284c7");
      sky.addColorStop(1, "#bae6fd");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h * 0.55);
      const sea = ctx.createLinearGradient(0, h * 0.55, 0, h);
      sea.addColorStop(0, "#0369a1");
      sea.addColorStop(1, "#0f172a");
      ctx.fillStyle = sea;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 2;
      for (let y = h * 0.62; y < h; y += 18) {
        ctx.beginPath();
        ctx.moveTo(30, y);
        ctx.lineTo(w - 30, y);
        ctx.stroke();
      }
    }),
  ];
}

function renderViewport() {
  const out = document.getElementById("preview-canvas");
  out.width = state.sourceCanvas.width;
  out.height = state.sourceCanvas.height;
  const ctx = out.getContext("2d");
  ctx.drawImage(state.sourceCanvas, 0, 0);

  if (state.viewMode === "sobel") {
    const src = ctx.getImageData(0, 0, out.width, out.height);
    const { imageData } = computeSobelImageData(src);
    ctx.putImageData(imageData, 0, 0);
  } else if (state.viewMode === "luminance") {
    const src = ctx.getImageData(0, 0, out.width, out.height);
    ctx.putImageData(computeLuminanceImageData(src), 0, 0);
  }

  if (state.showGrid) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 2; i++) {
      const x = (out.width / 3) * i;
      const y = (out.height / 3) * i;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, out.height); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(out.width, y); ctx.stroke();
    }
  }
}

function renderHistogram(histogram) {
  const canvas = document.getElementById("histogram-canvas");
  const ctx = canvas.getContext("2d");
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#060911";
  ctx.fillRect(0, 0, w, h);

  const channels = [
    { key: "r", color: "rgba(239, 68, 68, 0.65)" },
    { key: "g", color: "rgba(34, 197, 94, 0.65)" },
    { key: "b", color: "rgba(59, 130, 246, 0.65)" },
  ];
  const allVals = [...histogram.r, ...histogram.g, ...histogram.b];
  const maxPeak = Math.max(0.05, ...allVals);

  channels.forEach(({ key, color }) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    histogram[key].forEach((val, idx) => {
      const x = (idx / 15) * (w - 16) + 8;
      const y = h - 8 - (val / maxPeak) * (h - 18);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
}

function renderResults(result) {
  state.lastResult = result;
  document.getElementById("inference-meta").textContent = `${result.engine} • ${result.inference_ms} ms`;
  document.getElementById("dim-label").textContent = `${result.dimensions.width} × ${result.dimensions.height}px`;

  document.getElementById("predictions-list").innerHTML = result.predictions
    .map(
      (p) => `
      <div class="pred-row">
        <div class="pred-head">
          <span>${escapeHtml(p.label)}</span>
          <span>${p.percentage.toFixed(1)}%</span>
        </div>
        <div class="pred-track">
          <div class="pred-fill" style="width:${Math.min(100, Math.max(2, p.percentage))}%"></div>
        </div>
      </div>
    `
    )
    .join("");

  const m = result.metrics;
  document.getElementById("metrics-grid").innerHTML = `
    <div class="metric-box"><span class="metric-val">${Math.round(m.brightness * 100)}%</span><span class="metric-lbl">Brightness</span></div>
    <div class="metric-box"><span class="metric-val">${Math.round(m.contrast * 100)}%</span><span class="metric-lbl">Contrast</span></div>
    <div class="metric-box"><span class="metric-val">${Math.round(m.edge_density * 100)}%</span><span class="metric-lbl">Edge Density</span></div>
    <div class="metric-box"><span class="metric-val">${m.warmth >= 0 ? "+" : ""}${m.warmth.toFixed(2)}</span><span class="metric-lbl">Warmth</span></div>
  `;

  document.getElementById("palette-row").innerHTML = result.palette
    .map(
      (swatch) => `
      <button type="button" class="swatch-btn" data-hex="${escapeHtml(swatch.hex)}">
        <span class="swatch-dot" style="background:${escapeHtml(swatch.hex)}"></span>
        <span>${escapeHtml(swatch.hex)}</span>
      </button>
    `
    )
    .join("");

  renderHistogram(result.histogram);
}

function renderHistory() {
  const host = document.getElementById("history-list");
  if (!state.history.length) {
    host.innerHTML = `<div class="muted">No classifications recorded yet.</div>`;
    return;
  }
  host.innerHTML = state.history
    .map(
      (item) => `
      <div class="history-item">
        <div>
          <strong>${escapeHtml(item.top_label)}</strong>
          <div class="muted">${escapeHtml(item.filename)} &bull; ${(item.confidence * 100).toFixed(1)}%</div>
        </div>
        <span class="muted">${item.inference_ms}ms</span>
      </div>
    `
    )
    .join("");
}

async function runAnalysis(filename) {
  state.currentFilename = filename;
  const localAnalysis = analyzeCanvasLocally(state.sourceCanvas, filename);
  let finalResult = localAnalysis;

  if (state.apiAvailable) {
    try {
      const res = await fetch("api/analyze/base64", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename,
          data_url: state.sourceCanvas.toDataURL("image/png"),
        }),
      });
      if (res.ok) {
        finalResult = await res.json();
      }
    } catch {
      // Fallback already populated
    }
  }

  if (state.mobilenetReady) {
    try {
      const tfRes = await classifyWithMobileNet(state.sourceCanvas);
      if (tfRes) {
        finalResult = { ...finalResult, ...tfRes };
      }
    } catch (err) {
      toast(`MobileNet fallback: ${err.message}`);
    }
  }

  renderResults(finalResult);

  const histEntry = {
    id: finalResult.history_id || Date.now(),
    filename,
    top_label: finalResult.predictions[0].label,
    confidence: finalResult.predictions[0].confidence,
    inference_ms: finalResult.inference_ms,
  };
  state.history.unshift(histEntry);
  state.history = state.history.slice(0, 20);
  if (!state.apiAvailable) {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(state.history));
  }
  renderHistory();
}

function loadImageToStudio(src, filename) {
  const img = new Image();
  img.onload = () => {
    const maxW = 720;
    const scale = Math.min(1, maxW / img.width);
    state.sourceCanvas.width = Math.round(img.width * scale);
    state.sourceCanvas.height = Math.round(img.height * scale);
    state.sourceCanvas.getContext("2d").drawImage(img, 0, 0, state.sourceCanvas.width, state.sourceCanvas.height);
    renderViewport();
    runAnalysis(filename);
  };
  img.src = src;
}

async function startWebcam() {
  if (!navigator.mediaDevices?.getUserMedia) {
    toast("Webcam API unavailable in this browser.");
    return;
  }
  try {
    state.webcamStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
    const video = document.getElementById("webcam-video");
    video.srcObject = state.webcamStream;
    video.classList.remove("hidden");
    document.getElementById("preview-canvas").classList.add("hidden");
    document.getElementById("webcam-controls").classList.remove("hidden");
  } catch (err) {
    toast(`Camera access denied: ${err.message}`);
  }
}

function stopWebcam() {
  if (state.webcamStream) {
    state.webcamStream.getTracks().forEach((t) => t.stop());
    state.webcamStream = null;
  }
  document.getElementById("webcam-video").classList.add("hidden");
  document.getElementById("webcam-controls").classList.add("hidden");
  document.getElementById("preview-canvas").classList.remove("hidden");
}

function bindEvents(samples) {
  document.querySelectorAll("[data-view]").forEach((btn) =>
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-view]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.viewMode = btn.dataset.view;
      renderViewport();
    })
  );

  document.getElementById("grid-toggle").addEventListener("click", (e) => {
    state.showGrid = !state.showGrid;
    e.target.classList.toggle("active", state.showGrid);
    e.target.setAttribute("aria-pressed", String(state.showGrid));
    renderViewport();
  });

  document.getElementById("file-input").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => loadImageToStudio(reader.result, file.name);
    reader.readAsDataURL(file);
  });

  const dropzone = document.getElementById("dropzone");
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (!file || !file.type.startsWith("image/")) {
      toast("Please drop a valid image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => loadImageToStudio(reader.result, file.name);
    reader.readAsDataURL(file);
  });

  document.getElementById("sample-strip").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sample-id]");
    if (!btn) return;
    document.querySelectorAll(".sample-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const sample = samples.find((s) => s.id === btn.dataset.sampleId);
    if (sample) loadImageToStudio(sample.dataUrl, sample.id);
  });

  document.getElementById("palette-row").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-hex]");
    if (!btn) return;
    try {
      await navigator.clipboard.writeText(btn.dataset.hex);
      toast(`Copied ${btn.dataset.hex}`);
    } catch {
      toast(btn.dataset.hex);
    }
  });

  document.getElementById("tfjs-btn").addEventListener("click", async (e) => {
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = "Loading MobileNet...";
    try {
      await loadMobileNetModel();
      state.mobilenetReady = true;
      btn.textContent = "MobileNet v2 Active";
      toast("TensorFlow.js MobileNet v2 loaded!");
      runAnalysis(state.currentFilename);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Retry MobileNet";
      toast(`Using local CV engine (${err.message})`);
    }
  });

  document.getElementById("webcam-btn").addEventListener("click", startWebcam);
  document.getElementById("stop-webcam-btn").addEventListener("click", stopWebcam);
  document.getElementById("capture-btn").addEventListener("click", () => {
    const video = document.getElementById("webcam-video");
    state.sourceCanvas.width = video.videoWidth || 640;
    state.sourceCanvas.height = video.videoHeight || 480;
    state.sourceCanvas.getContext("2d").drawImage(video, 0, 0);
    stopWebcam();
    renderViewport();
    runAnalysis("webcam-capture.png");
  });

  document.getElementById("export-btn").addEventListener("click", () => {
    if (!state.lastResult) return;
    const blob = new Blob([JSON.stringify(state.lastResult, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `visionlens-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("clear-history-btn").addEventListener("click", () => {
    state.history = [];
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    renderHistory();
  });
}

async function init() {
  const samples = buildSampleScenes();
  document.getElementById("sample-strip").innerHTML = samples
    .map(
      (s, i) => `
      <button type="button" class="sample-btn ${i === 0 ? "active" : ""}" data-sample-id="${escapeHtml(s.id)}">
        <img class="sample-thumb" src="${s.dataUrl}" alt="${escapeHtml(s.title)}" />
        <span>${escapeHtml(s.title)}</span>
      </button>
    `
    )
    .join("");

  bindEvents(samples);

  const badge = document.getElementById("api-badge");
  try {
    const res = await fetch("api/health", { cache: "no-store" });
    state.apiAvailable = res.ok;
  } catch {
    state.apiAvailable = false;
  }

  if (state.apiAvailable) {
    badge.textContent = "FastAPI + SQLite";
    badge.classList.add("live");
    try {
      const h = await fetch("api/history");
      if (h.ok) {
        const data = await h.json();
        state.history = data.entries;
      }
    } catch {
      // Ignore
    }
  } else {
    badge.textContent = "Browser CV Mode";
    badge.classList.add("demo");
    try {
      state.history = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "[]");
    } catch {
      state.history = [];
    }
  }

  renderHistory();
  loadImageToStudio(samples[0].dataUrl, samples[0].id);
}

init();
