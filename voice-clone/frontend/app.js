const MAX_FILES = 10;

const state = {
  stagedFiles: [],
  voices: [],
  searchQuery: "",
  selectedVoiceId: null,
  expandedVoiceIds: new Set(),
  languages: {},
};

let activeAudio = null;

const els = {
  modelStatusBadge: document.getElementById("modelStatusBadge"),
  modelStatusText: document.getElementById("modelStatusText"),
  preloadBtn: document.getElementById("preloadBtn"),
  tabVoicesBtn: document.getElementById("tabVoicesBtn"),
  tabNewVoiceBtn: document.getElementById("tabNewVoiceBtn"),
  tabVoicesPanel: document.getElementById("tabVoicesPanel"),
  tabNewVoicePanel: document.getElementById("tabNewVoicePanel"),
  voiceSearchInput: document.getElementById("voiceSearchInput"),
  createVoiceForm: document.getElementById("createVoiceForm"),
  voiceName: document.getElementById("voiceName"),
  dropZone: document.getElementById("dropZone"),
  fileInput: document.getElementById("fileInput"),
  clearFilesBtn: document.getElementById("clearFilesBtn"),
  fileCountPill: document.getElementById("fileCountPill"),
  stagedFileList: document.getElementById("stagedFileList"),
  createVoiceBtn: document.getElementById("createVoiceBtn"),
  savedCountLabel: document.getElementById("savedCountLabel"),
  voiceLibrary: document.getElementById("voiceLibrary"),
  selectedVoiceBadge: document.getElementById("selectedVoiceBadge"),
  cloneSpeechForm: document.getElementById("cloneSpeechForm"),
  speechText: document.getElementById("speechText"),
  charCount: document.getElementById("charCount"),
  languageSelect: document.getElementById("languageSelect"),
  speedRange: document.getElementById("speedRange"),
  speedValue: document.getElementById("speedValue"),
  generateBtn: document.getElementById("generateBtn"),
  generateStatus: document.getElementById("generateStatus"),
  outputsList: document.getElementById("outputsList"),
  toast: document.getElementById("toast"),
  openApiGuideBtn: document.getElementById("openApiGuideBtn"),
  apiModal: document.getElementById("apiModal"),
  closeApiModalBtn: document.getElementById("closeApiModalBtn"),
  apiModalSubtitle: document.getElementById("apiModalSubtitle"),
  apiCodeSnippet: document.getElementById("apiCodeSnippet"),
  copyCodeBtn: document.getElementById("copyCodeBtn"),
};

const PLAY_ICON = `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`;

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.add("hidden"), 3500);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function createAudioPlayer(src, { autoplay = false, compact = false } = {}) {
  const audio = new Audio(src);
  audio.preload = "metadata";

  const wrapper = document.createElement("div");
  wrapper.className = `player ${compact ? "player-compact" : ""}`;
  wrapper.innerHTML = `
    <button type="button" class="play-btn" aria-label="Play audio">${PLAY_ICON}</button>
    <div class="player-track" role="slider" aria-label="Audio progress" tabindex="0">
      <div class="player-fill"></div>
    </div>
    <span class="player-time">0:00</span>
  `;

  const btn = wrapper.querySelector(".play-btn");
  const track = wrapper.querySelector(".player-track");
  const fill = wrapper.querySelector(".player-fill");
  const timeEl = wrapper.querySelector(".player-time");

  const syncPlayState = (playing) => {
    btn.classList.toggle("playing", playing);
    btn.innerHTML = playing ? PAUSE_ICON : PLAY_ICON;
  };

  btn.addEventListener("click", () => {
    if (audio.paused) {
      if (activeAudio && activeAudio !== audio) activeAudio.pause();
      activeAudio = audio;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  });

  track.addEventListener("click", (e) => {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const rect = track.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    audio.currentTime = pct * audio.duration;
  });

  audio.addEventListener("loadedmetadata", () => {
    timeEl.textContent = compact
      ? formatTime(audio.duration)
      : `0:00 / ${formatTime(audio.duration)}`;
  });

  audio.addEventListener("timeupdate", () => {
    const dur = audio.duration || 0;
    const pct = dur > 0 ? (audio.currentTime / dur) * 100 : 0;
    fill.style.width = `${pct}%`;
    timeEl.textContent = compact
      ? formatTime(audio.currentTime)
      : `${formatTime(audio.currentTime)} / ${formatTime(dur)}`;
  });

  audio.addEventListener("play", () => {
    if (activeAudio && activeAudio !== audio) activeAudio.pause();
    activeAudio = audio;
    syncPlayState(true);
  });

  audio.addEventListener("pause", () => syncPlayState(false));
  audio.addEventListener("ended", () => {
    syncPlayState(false);
    fill.style.width = "0%";
  });

  if (autoplay) {
    audio.play().catch(() => {});
  }

  return wrapper;
}

function switchTab(tab) {
  const showVoices = tab === "voices";
  els.tabVoicesBtn.classList.toggle("active", showVoices);
  els.tabNewVoiceBtn.classList.toggle("active", !showVoices);
  els.tabVoicesBtn.setAttribute("aria-selected", String(showVoices));
  els.tabNewVoiceBtn.setAttribute("aria-selected", String(!showVoices));
  els.tabVoicesPanel.classList.toggle("hidden", !showVoices);
  els.tabNewVoicePanel.classList.toggle("hidden", showVoices);
}

async function fetchHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    state.languages = data.languages || {};
    renderLanguages();

    if (data.model_loaded) {
      els.modelStatusBadge.classList.add("badge-ready");
      els.modelStatusText.textContent = `AI Model Ready (${data.device.toUpperCase()})`;
      els.preloadBtn.classList.add("hidden");
    } else {
      els.modelStatusBadge.classList.remove("badge-ready");
      els.modelStatusText.textContent = `Model Idle (${data.device.toUpperCase()})`;
      els.preloadBtn.classList.remove("hidden");
    }
  } catch {
    els.modelStatusText.textContent = "Backend unreachable";
  }
}

function renderLanguages() {
  if (els.languageSelect.options.length > 0) return;
  for (const [code, label] of Object.entries(state.languages)) {
    const opt = document.createElement("option");
    opt.value = code;
    opt.textContent = label;
    els.languageSelect.appendChild(opt);
  }
}

function addFiles(fileList) {
  const incoming = Array.from(fileList);
  for (const file of incoming) {
    if (state.stagedFiles.length >= MAX_FILES) {
      showToast(`Maximum ${MAX_FILES} audio files allowed.`);
      break;
    }
    state.stagedFiles.push({
      file,
      url: URL.createObjectURL(file),
    });
  }
  renderStagedFiles();
}

function removeStagedFile(index) {
  const [removed] = state.stagedFiles.splice(index, 1);
  if (removed) URL.revokeObjectURL(removed.url);
  renderStagedFiles();
}

function renderStagedFiles() {
  els.fileCountPill.textContent = `${state.stagedFiles.length}/${MAX_FILES}`;
  els.clearFilesBtn.classList.toggle("hidden", state.stagedFiles.length === 0);
  els.createVoiceBtn.disabled =
    state.stagedFiles.length === 0 || !els.voiceName.value.trim();

  els.stagedFileList.innerHTML = "";
  state.stagedFiles.forEach((item, idx) => {
    const li = document.createElement("li");
    li.className = "file-item";
    li.innerHTML = `
      <div class="file-meta">
        <span class="file-name" title="${item.file.name}">${idx + 1}. ${item.file.name}</span>
        <span class="file-size">${formatBytes(item.file.size)}</span>
      </div>
      <div class="file-player-slot"></div>
      <button type="button" class="btn-icon" title="Remove file">✕</button>
    `;
    li.querySelector(".file-player-slot").appendChild(
      createAudioPlayer(item.url, { compact: true })
    );
    li.querySelector(".btn-icon").addEventListener("click", () => removeStagedFile(idx));
    els.stagedFileList.appendChild(li);
  });
}

async function fetchVoices() {
  const res = await fetch("/api/voices");
  const data = await res.json();
  state.voices = data.voices || [];

  if (state.voices.length > 0 && !state.voices.some((v) => v.id === state.selectedVoiceId)) {
    state.selectedVoiceId = state.voices[0].id;
  } else if (state.voices.length === 0) {
    state.selectedVoiceId = null;
  }

  renderVoices();
  updateGenerateState();
}

function renderVoices() {
  els.savedCountLabel.textContent = String(state.voices.length);

  const q = state.searchQuery.trim().toLowerCase();
  const filtered = q
    ? state.voices.filter((v) => v.name.toLowerCase().includes(q))
    : state.voices;

  if (state.voices.length === 0) {
    els.voiceLibrary.innerHTML = `<p class="empty-state">No cloned voices yet. Switch to "+ New Voice" to upload 1–10 audio files.</p>`;
    return;
  }

  if (filtered.length === 0) {
    els.voiceLibrary.innerHTML = `<p class="empty-state">No voices match "${state.searchQuery}".</p>`;
    return;
  }

  els.voiceLibrary.innerHTML = "";
  for (const voice of filtered) {
    const card = document.createElement("div");
    card.className = `voice-card ${voice.id === state.selectedVoiceId ? "selected" : ""}`;
    const isExpanded = state.expandedVoiceIds.has(voice.id);

    card.innerHTML = `
      <div class="voice-card-header">
        <div>
          <div class="voice-card-title">${voice.name}</div>
          <div class="voice-card-sub">${voice.sample_count} reference file${voice.sample_count === 1 ? "" : "s"}</div>
        </div>
        <div class="voice-card-actions">
          <button type="button" class="btn btn-secondary btn-sm toggle-samples-btn">${isExpanded ? "Hide" : "Files"}</button>
          <a class="btn btn-secondary btn-sm export-voice-btn" href="/api/voices/${voice.id}/export" download>Export</a>
          <button type="button" class="btn-icon delete-voice-btn" title="Delete voice">🗑</button>
        </div>
      </div>
      <div class="voice-samples ${isExpanded ? "" : "hidden"}"></div>
    `;

    const samplesBox = card.querySelector(".voice-samples");
    for (let i = 0; i < (voice.samples || []).length; i++) {
      const s = voice.samples[i];
      const row = document.createElement("div");
      row.className = "sample-row";
      row.innerHTML = `<span class="sample-name" title="${s.original_name}">${i + 1}. ${s.original_name}</span>`;
      row.appendChild(
        createAudioPlayer(`/api/voices/${voice.id}/samples/${s.wav_file}`, { compact: true })
      );
      samplesBox.appendChild(row);
    }

    card.addEventListener("click", (e) => {
      if (e.target.closest("button") || e.target.closest("a") || e.target.closest(".player") || e.target.closest(".voice-samples")) return;
      state.selectedVoiceId = voice.id;
      renderVoices();
      updateGenerateState();
      els.speechText.focus();
    });

    const toggleBtn = card.querySelector(".toggle-samples-btn");
    toggleBtn.addEventListener("click", () => {
      const isHidden = samplesBox.classList.toggle("hidden");
      if (isHidden) {
        state.expandedVoiceIds.delete(voice.id);
        toggleBtn.textContent = "Files";
      } else {
        state.expandedVoiceIds.add(voice.id);
        toggleBtn.textContent = "Hide";
      }
    });

    card.querySelector(".delete-voice-btn").addEventListener("click", async () => {
      if (!confirm(`Delete voice profile "${voice.name}" and its ${voice.sample_count} files?`)) return;
      state.expandedVoiceIds.delete(voice.id);
      await fetch(`/api/voices/${voice.id}`, { method: "DELETE" });
      showToast(`Deleted "${voice.name}"`);
      await fetchVoices();
    });
    els.voiceLibrary.appendChild(card);
  }
}

function updateGenerateState() {
  const selected = state.voices.find((v) => v.id === state.selectedVoiceId);
  if (selected) {
    els.selectedVoiceBadge.textContent = `${selected.name} (${selected.sample_count} files)`;
  } else {
    els.selectedVoiceBadge.textContent = "No voice selected";
  }
  els.generateBtn.disabled = !selected || !els.speechText.value.trim();
}

// Event Listeners
els.tabVoicesBtn.addEventListener("click", () => switchTab("voices"));
els.tabNewVoiceBtn.addEventListener("click", () => switchTab("new"));
els.voiceSearchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderVoices();
});

els.dropZone.addEventListener("click", () => els.fileInput.click());
els.dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") els.fileInput.click();
});
els.fileInput.addEventListener("change", (e) => {
  addFiles(e.target.files);
  els.fileInput.value = "";
});
els.dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropZone.classList.add("drag-over");
});
els.dropZone.addEventListener("dragleave", () => els.dropZone.classList.remove("drag-over"));
els.dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropZone.classList.remove("drag-over");
  addFiles(e.dataTransfer.files);
});

els.clearFilesBtn.addEventListener("click", () => {
  state.stagedFiles.forEach((item) => URL.revokeObjectURL(item.url));
  state.stagedFiles = [];
  renderStagedFiles();
});

els.voiceName.addEventListener("input", () => {
  els.createVoiceBtn.disabled =
    state.stagedFiles.length === 0 || !els.voiceName.value.trim();
});

els.createVoiceForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = els.voiceName.value.trim();
  if (!name || state.stagedFiles.length === 0) return;

  els.createVoiceBtn.disabled = true;
  els.createVoiceBtn.textContent = "Processing & Normalizing Audio...";

  try {
    const formData = new FormData();
    formData.append("name", name);
    for (const item of state.stagedFiles) {
      formData.append("files", item.file);
    }

    const res = await fetch("/api/voices", { method: "POST", body: formData });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Failed to create voice profile");

    state.stagedFiles.forEach((item) => URL.revokeObjectURL(item.url));
    state.stagedFiles = [];
    els.voiceName.value = "";
    renderStagedFiles();

    state.selectedVoiceId = data.id;
    await fetchVoices();
    switchTab("voices");
    showToast(`Voice "${data.name}" cloned from ${data.sample_count} files!`);
  } catch (err) {
    showToast(err.message);
  } finally {
    els.createVoiceBtn.textContent = "Create Cloned Voice Profile";
    els.createVoiceBtn.disabled =
      state.stagedFiles.length === 0 || !els.voiceName.value.trim();
  }
});

els.speechText.addEventListener("input", () => {
  els.charCount.textContent = `${els.speechText.value.length} chars`;
  updateGenerateState();
});

els.speechText.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !els.generateBtn.disabled) {
    e.preventDefault();
    els.cloneSpeechForm.requestSubmit();
  }
});

els.speedRange.addEventListener("input", () => {
  els.speedValue.textContent = `${Number(els.speedRange.value).toFixed(2)}x`;
});

els.preloadBtn.addEventListener("click", async () => {
  els.preloadBtn.disabled = true;
  els.preloadBtn.textContent = "Loading Model (~1.8GB first time)...";
  try {
    const res = await fetch("/api/model/preload", { method: "POST" });
    if (!res.ok) throw new Error("Failed to preload model");
    await fetchHealth();
    showToast("XTTS-v2 AI model loaded and ready!");
  } catch (err) {
    showToast(err.message);
    els.preloadBtn.disabled = false;
    els.preloadBtn.textContent = "Preload AI Model";
  }
});

els.cloneSpeechForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.selectedVoiceId || !els.speechText.value.trim()) return;

  els.generateBtn.disabled = true;
  els.generateBtn.textContent = "Synthesizing Cloned Speech...";
  els.generateStatus.textContent =
    "Generating audio locally (first run downloads XTTS-v2 weights ~1.8GB)...";
  els.generateStatus.classList.remove("hidden");

  const start = Date.now();
  const timer = setInterval(() => {
    const sec = ((Date.now() - start) / 1000).toFixed(1);
    els.generateStatus.textContent = `Synthesizing locally... (${sec}s elapsed)`;
  }, 500);

  try {
    const formData = new FormData();
    formData.append("voice_id", state.selectedVoiceId);
    formData.append("text", els.speechText.value.trim());
    formData.append("language", els.languageSelect.value || "en");
    formData.append("speed", els.speedRange.value);

    const res = await fetch("/api/clone", { method: "POST", body: formData });
    const rawText = await res.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error(rawText || `Server error (${res.status})`);
    }
    if (!res.ok) throw new Error(data.detail || "Generation failed");

    prependOutputCard(data);
    await fetchHealth();
    showToast(`Audio generated in ${data.generation_sec ?? ((Date.now() - start) / 1000).toFixed(1)}s!`);
  } catch (err) {
    showToast(err.message);
  } finally {
    clearInterval(timer);
    els.generateBtn.textContent = "Generate Cloned Audio";
    els.generateStatus.classList.add("hidden");
    updateGenerateState();
  }
});

function buildOutputCard(item, autoplay = false) {
  const card = document.createElement("div");
  card.className = "output-card";
  const genTime = item.generation_sec ? ` · ${item.generation_sec}s` : "";
  card.innerHTML = `
    <div class="output-top">
      <span class="pill pill-accent">${item.voice_name} · ${item.samples_used} files · ${item.language.toUpperCase()}${genTime}</span>
      <div style="display:flex;align-items:center;gap:6px;">
        <a class="btn btn-secondary btn-sm" href="${item.audio_url}" download="${item.filename}">Download WAV</a>
        <button type="button" class="btn-icon" title="Delete clip">🗑</button>
      </div>
    </div>
    <p class="output-text">${item.text}</p>
    <div class="output-player-slot"></div>
  `;
  card.querySelector(".output-player-slot").appendChild(
    createAudioPlayer(item.audio_url, { autoplay })
  );
  card.querySelector(".btn-icon").addEventListener("click", async () => {
    await fetch(`/api/outputs/${item.id}`, { method: "DELETE" });
    card.remove();
    if (els.outputsList.children.length === 0) {
      els.outputsList.innerHTML = `<p class="empty-state">Your generated cloned audio clips will appear here.</p>`;
    }
    showToast("Deleted audio clip");
  });
  return card;
}

function prependOutputCard(item) {
  const empty = els.outputsList.querySelector(".empty-state");
  if (empty) empty.remove();
  els.outputsList.prepend(buildOutputCard(item, true));
}

async function fetchOutputs() {
  try {
    const res = await fetch("/api/outputs");
    const data = await res.json();
    const outputs = data.outputs || [];
    if (outputs.length === 0) return;
    els.outputsList.innerHTML = "";
    for (const item of outputs) {
      els.outputsList.appendChild(buildOutputCard(item, false));
    }
  } catch {
    // ignore
  }
}

// Init
fetchHealth();
fetchVoices();
fetchOutputs();

// Use in Project / API Guide Modal
let activeCodeLang = "python";

function renderApiSnippet() {
  const voice = state.voices.find((v) => v.id === state.selectedVoiceId);
  const voiceId = voice ? voice.id : "YOUR_VOICE_ID";
  const voiceName = voice ? voice.name : "selected voice";
  const lang = els.languageSelect.value || "en";
  const origin = window.location.origin;

  els.apiModalSubtitle.textContent = `Using voice "${voiceName}" (${voiceId}) via ${origin}`;

  const snippets = {
    python: `import json, urllib.parse, urllib.request

data = urllib.parse.urlencode({
    "voice_id": "${voiceId}",
    "text": "Hello from my Python project!",
    "language": "${lang}",
    "speed": "1.0",
}).encode()

req = urllib.request.Request("${origin}/api/clone", data=data, method="POST")
resp = json.loads(urllib.request.urlopen(req).read())
urllib.request.urlretrieve("${origin}" + resp["audio_url"], "output.wav")`,
    js: `const form = new FormData();
form.append("voice_id", "${voiceId}");
form.append("text", "Hello from my JavaScript project!");
form.append("language", "${lang}");
form.append("speed", "1.0");

const res = await fetch("${origin}/api/clone", { method: "POST", body: form });
const { audio_url } = await res.json();
// Audio URL: ${origin}\${audio_url}`,
    curl: `curl -X POST "${origin}/api/clone" \\
  -F "voice_id=${voiceId}" \\
  -F "text=Hello from cURL!" \\
  -F "language=${lang}" \\
  -F "speed=1.0"`,
  };

  els.apiCodeSnippet.textContent = snippets[activeCodeLang];
}

els.openApiGuideBtn.addEventListener("click", () => {
  renderApiSnippet();
  els.apiModal.classList.remove("hidden");
});

els.closeApiModalBtn.addEventListener("click", () => {
  els.apiModal.classList.add("hidden");
});

els.apiModal.addEventListener("click", (e) => {
  if (e.target === els.apiModal) els.apiModal.classList.add("hidden");
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !els.apiModal.classList.contains("hidden")) {
    els.apiModal.classList.add("hidden");
  }
});

document.querySelectorAll(".code-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".code-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    activeCodeLang = tab.dataset.lang;
    renderApiSnippet();
  });
});

els.copyCodeBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(els.apiCodeSnippet.textContent);
  showToast("Copied snippet to clipboard!");
});
