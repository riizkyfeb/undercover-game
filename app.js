(() => {
  "use strict";

  const STORAGE_KEY = "undercover_tim_state_v1";
  const AVATAR_COLORS = [
    "#1b6b5c", "#cf4a32", "#2f5f8f", "#b87c14", "#8a415f",
    "#3a7d44", "#c45c3e", "#4d6b7c", "#9c5b2f", "#2c7a7b"
  ];
  const ROLE_POINTS = {
    civilian: 2,
    mrwhite: 6,
    undercover: 10
  };
  const ROLE_LABELS = {
    civilian: "Warga",
    undercover: "Undercover",
    mrwhite: "Mr. White"
  };

  /* ---------- Helpers ---------- */
  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function shuffle(arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function uid(prefix = "id") {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function getInitials(name) {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function avatarColorFor(name, idx = 0) {
    let hash = idx;
    const s = String(name || "");
    for (let i = 0; i < s.length; i++) {
      hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    }
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function formatTimestamp(ts) {
    try {
      return new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      }).format(new Date(ts));
    } catch {
      return "";
    }
  }

  function suggestedRoles(count) {
    const n = Math.max(3, Math.min(20, count));
    if (n <= 4) return { uc: 1, mw: 0 };
    if (n <= 6) return { uc: 1, mw: 1 };
    if (n <= 8) return { uc: 2, mw: 1 };
    if (n <= 10) return { uc: 2, mw: 2 };
    if (n <= 12) return { uc: 3, mw: 1 };
    if (n <= 15) return { uc: 3, mw: 2 };
    if (n <= 17) return { uc: 4, mw: 2 };
    return { uc: 4, mw: 3 };
  }

  function parseBulkPairs(rawText) {
    const lines = String(rawText || "").split(/\r?\n/);
    const pairs = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      let parts = null;
      if (line.includes("|")) parts = line.split("|");
      else if (line.includes(";")) parts = line.split(";");
      else if (line.includes("\t")) parts = line.split("\t");
      else if (line.includes(" - ")) parts = line.split(" - ");
      else if (line.includes(" / ")) parts = line.split(" / ");
      else if ((line.match(/,/g) || []).length === 1) parts = line.split(",");

      if (!parts || parts.length < 2) continue;
      const a = parts[0].trim();
      const b = parts.slice(1).join(" ").trim();
      if (a && b && normalizeText(a) !== normalizeText(b)) {
        pairs.push({ id: uid("pair"), a, b });
      }
    }
    return pairs;
  }

  /* ---------- Sound Engine (Web Audio API) ---------- */
  let audioCtx = null;
  function playTone(type) {
    if (!state.soundEnabled) return;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime;
      const playNote = (freq, start, dur, vol = 0.06, wave = "triangle") => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };
      if (type === "flip") {
        playNote(440, 0, 0.1, 0.05, "sine");
        playNote(587.33, 0.05, 0.14, 0.045, "sine");
      } else if (type === "click") {
        playNote(520, 0, 0.06, 0.03, "sine");
      } else if (type === "eliminate") {
        playNote(260, 0, 0.18, 0.065, "triangle");
        playNote(196, 0.11, 0.28, 0.06, "triangle");
      } else if (type === "timerEnd") {
        playNote(660, 0, 0.16, 0.07, "sine");
        playNote(660, 0.22, 0.16, 0.07, "sine");
        playNote(880, 0.44, 0.3, 0.08, "sine");
      } else if (type === "win") {
        playNote(523.25, 0, 0.16, 0.06, "triangle");
        playNote(659.25, 0.1, 0.16, 0.06, "triangle");
        playNote(783.99, 0.2, 0.18, 0.06, "triangle");
        playNote(1046.5, 0.32, 0.36, 0.07, "triangle");
      }
    } catch {
      /* Audio playback optional */
    }
  }

  /* ---------- Persistent State ---------- */
  function createDefaultState() {
    return {
      theme: "light",
      soundEnabled: true,
      players: ["Rina", "Budi", "Sari", "Dimas", "Nadia"],
      roles: { uc: 1, mw: 1, mystery: false },
      categories: deepClone(DEFAULT_CATEGORIES),
      selectedCategoryIds: ["kantor-tim", "kalimat-situasi"],
      usedPairIds: [],
      settings: {
        showTopicHint: false,
        mrWhiteNotFirst: true,
        clueNotes: true,
        votingMode: "quick",
        timerSeconds: 90
      },
      scores: {},
      history: []
    };
  }

  function loadState() {
    const def = createDefaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      const merged = {
        ...def,
        ...parsed,
        roles: { ...def.roles, ...(parsed.roles || {}) },
        settings: { ...def.settings, ...(parsed.settings || {}) },
        scores: parsed.scores && typeof parsed.scores === "object" ? parsed.scores : {},
        history: Array.isArray(parsed.history) ? parsed.history : [],
        usedPairIds: Array.isArray(parsed.usedPairIds) ? parsed.usedPairIds : [],
        players: Array.isArray(parsed.players) ? parsed.players : def.players,
        categories: Array.isArray(parsed.categories) && parsed.categories.length
          ? parsed.categories
          : def.categories
      };
      const validIds = new Set(merged.categories.map((c) => c.id));
      merged.selectedCategoryIds = (Array.isArray(parsed.selectedCategoryIds) ? parsed.selectedCategoryIds : [])
        .filter((id) => validIds.has(id));
      if (!merged.selectedCategoryIds.length && merged.categories.length) {
        merged.selectedCategoryIds = [merged.categories[0].id];
      }
      return merged;
    } catch {
      return def;
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* Storage full or disabled */
    }
  }

  let state = loadState();
  let currentView = "setup";
  let setupTypeFilter = "all";
  let topicsTypeFilter = "all";
  let topicsSearch = "";
  let showSpoilers = false;
  let confirmCallback = null;
  let editorCategoryId = null;
  let editorShowPairs = false;
  let editorTempEmoji = "🎯";
  let activeGame = null;
  let timerInterval = null;

  /* ---------- DOM References ---------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ---------- Toast & Modal Helpers ---------- */
  function showToast(message) {
    const container = $("#toast-container");
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, 2400);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("is-open");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("is-open");
  }

  function askConfirm(title, message, onConfirm, okLabel = "Ya, Lanjutkan") {
    $("#modal-confirm-title").textContent = title;
    $("#modal-confirm-message").textContent = message;
    $("#btn-confirm-ok").textContent = okLabel;
    confirmCallback = onConfirm;
    openModal("modal-confirm");
  }

  /* ---------- Theme & Sound ---------- */
  function applyThemeAndSound() {
    document.documentElement.setAttribute("data-theme", state.theme);
    $("#icon-theme-moon").style.display = state.theme === "light" ? "" : "none";
    $("#icon-theme-sun").style.display = state.theme === "dark" ? "" : "none";
    $("#icon-sound-on").style.display = state.soundEnabled ? "" : "none";
    $("#icon-sound-off").style.display = state.soundEnabled ? "none" : "";
    $("#btn-sound-toggle").setAttribute(
      "aria-label",
      state.soundEnabled ? "Matikan efek suara" : "Aktifkan efek suara"
    );
  }

  /* ---------- Navigation ---------- */
  function switchView(view) {
    currentView = view;
    $$(".view").forEach((v) => v.classList.remove("is-active"));
    const target = document.getElementById(`view-${view}`);
    if (target) target.classList.add("is-active");

    $$(".nav-tab").forEach((tab) => {
      const tabNav = tab.getAttribute("data-nav");
      const active = tabNav === view || (view === "game" && tabNav === "setup");
      tab.classList.toggle("is-active", active);
    });

    if (view === "setup") renderSetup();
    else if (view === "topics") renderTopicsManager();
    else if (view === "scores") renderScores();
    else if (view === "game") renderGame();

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateNavBadge() {
    $("#nav-topics-badge").textContent = String(state.selectedCategoryIds.length);
  }

  /* ---------- Category & Pair Pool Helpers ---------- */
  function getSelectedCategories() {
    const set = new Set(state.selectedCategoryIds);
    return state.categories.filter((c) => set.has(c.id));
  }

  function getPairPool(categories = getSelectedCategories()) {
    const all = [];
    for (const cat of categories) {
      for (const p of cat.pairs || []) {
        all.push({
          ...p,
          categoryId: cat.id,
          categoryName: cat.name,
          categoryEmoji: cat.emoji,
          categoryType: cat.type
        });
      }
    }
    return all;
  }

  function getAvailablePairs() {
    const used = new Set(state.usedPairIds);
    const pool = getPairPool();
    return {
      pool,
      remaining: pool.filter((p) => !used.has(p.id))
    };
  }

  function clampRoles() {
    const n = Math.max(3, state.players.length);
    const maxInfiltrators = Math.max(1, n - 2);
    let uc = Math.max(0, Number(state.roles.uc) || 0);
    let mw = Math.max(0, Number(state.roles.mw) || 0);

    if (uc + mw < 1) uc = 1;
    while (uc + mw > maxInfiltrators) {
      if (mw > 0) mw--;
      else if (uc > 1) uc--;
      else break;
    }
    state.roles.uc = uc;
    state.roles.mw = mw;
  }

  /* ---------- View 1: Setup Renderer ---------- */
  function renderSetup() {
    updateNavBadge();
    const n = state.players.length;
    clampRoles();

    $("#player-count-pill").textContent = `${n} / 20`;
    const chipsEl = $("#player-chips");
    if (!n) {
      chipsEl.innerHTML = `<p class="text-sm text-muted">Belum ada pemain. Tambahkan minimal 3 pemain untuk mulai.</p>`;
    } else {
      chipsEl.innerHTML = state.players.map((name, idx) => `
        <span class="player-chip">
          <span class="avatar" style="background:${avatarColorFor(name, idx)}">${escapeHtml(getInitials(name))}</span>
          <span>${escapeHtml(name)}</span>
          <button type="button" class="chip-remove" data-remove-player="${idx}" aria-label="Hapus ${escapeHtml(name)}">×</button>
        </span>
      `).join("");
    }

    // Roles
    const uc = state.roles.uc;
    const mw = state.roles.mw;
    const civ = Math.max(0, n - uc - mw);
    $("#role-count-civ").textContent = String(civ);
    $("#role-count-uc").textContent = String(uc);
    $("#role-count-mw").textContent = String(mw);

    const maxInf = Math.max(1, n - 2);
    $("#btn-uc-dec").disabled = uc <= 0 || (uc === 1 && mw === 0);
    $("#btn-uc-inc").disabled = n < 3 || uc + mw >= maxInf;
    $("#btn-mw-dec").disabled = mw <= 0 || (mw === 1 && uc === 0);
    $("#btn-mw-inc").disabled = n < 3 || uc + mw >= maxInf;

    $("#toggle-mystery-roles").checked = Boolean(state.roles.mystery);

    // Topics summary
    const selectedCats = getSelectedCategories();
    const { pool, remaining } = getAvailablePairs();
    let summaryText = "Belum ada topik dipilih";
    if (selectedCats.length === 1) {
      summaryText = `${selectedCats[0].emoji} ${selectedCats[0].name}`;
    } else if (selectedCats.length === state.categories.length && selectedCats.length > 1) {
      summaryText = `Campur Semua Topik (${selectedCats.length})`;
    } else if (selectedCats.length > 1) {
      summaryText = `Campur ${selectedCats.length} Topik (${selectedCats.map((c) => c.emoji).join(" ")})`;
    }
    $("#setup-topic-summary").textContent = summaryText;
    $("#setup-pair-remaining").textContent = pool.length
      ? `${remaining.length} / ${pool.length} pasangan belum dimainkan`
      : "Topik terpilih belum memiliki pasangan kata/kalimat";
    $("#btn-reset-used-pairs").style.display = remaining.length < pool.length ? "" : "none";

    // Filter pills
    $$("#setup-type-filters .filter-pill").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-type") === setupTypeFilter);
    });

    // Topic pill grid
    const filtered = state.categories.filter((c) => {
      if (setupTypeFilter === "kata") return c.type === "kata";
      if (setupTypeFilter === "kalimat") return c.type === "kalimat";
      if (setupTypeFilter === "custom") return !c.builtin;
      return true;
    });

    const selectedSet = new Set(state.selectedCategoryIds);
    const usedSet = new Set(state.usedPairIds);
    const grid = $("#setup-topic-grid");
    if (!filtered.length) {
      grid.innerHTML = `<p class="text-sm text-muted" style="grid-column:1/-1;">Belum ada topik untuk filter ini. Klik <strong>+ Topik Baru</strong> untuk membuatnya.</p>`;
    } else {
      grid.innerHTML = filtered.map((cat) => {
        const isSel = selectedSet.has(cat.id);
        const total = (cat.pairs || []).length;
        const left = (cat.pairs || []).filter((p) => !usedSet.has(p.id)).length;
        return `
          <button type="button" class="topic-pill ${isSel ? "is-selected" : ""}" data-toggle-cat="${escapeHtml(cat.id)}" aria-pressed="${isSel}">
            <span class="topic-pill-left">
              <span class="topic-emoji">${escapeHtml(cat.emoji)}</span>
              <span style="min-width:0; display:flex; flex-direction:column;">
                <span class="topic-pill-name">${escapeHtml(cat.name)}</span>
                <span class="topic-pill-meta">${cat.type === "kalimat" ? "Kalimat" : "Kata"}${!cat.builtin ? " • Kustom" : ""}</span>
              </span>
            </span>
            <span class="topic-pill-meta">${left}/${total}</span>
          </button>
        `;
      }).join("");
    }

    // Settings
    $("#toggle-topic-hint").checked = Boolean(state.settings.showTopicHint);
    $("#toggle-mw-not-first").checked = Boolean(state.settings.mrWhiteNotFirst);
    $("#toggle-clue-notes").checked = Boolean(state.settings.clueNotes);
    $("#select-voting-mode").value = state.settings.votingMode;
    $("#select-timer-seconds").value = String(state.settings.timerSeconds);

    // Validation
    const msgEl = $("#setup-validation");
    const err = getSetupError();
    if (err) {
      msgEl.textContent = err;
      msgEl.classList.add("is-visible");
      $("#btn-start-game").disabled = true;
    } else {
      msgEl.classList.remove("is-visible");
      $("#btn-start-game").disabled = false;
    }
  }

  function getSetupError() {
    if (state.players.length < 3) return "Tambahkan minimal 3 pemain untuk memulai permainan.";
    if (state.players.length > 20) return "Maksimal 20 pemain dalam satu ronde.";
    if (!state.selectedCategoryIds.length) return "Pilih minimal satu topik atau kategori kata.";
    const { pool } = getAvailablePairs();
    if (!pool.length) return "Topik yang dipilih belum punya pasangan kata/kalimat. Tambahkan isi topik terlebih dahulu.";
    if (state.roles.uc + state.roles.mw < 1) return "Minimal harus ada 1 penyusup (Undercover atau Mr. White).";
    return "";
  }

  /* ---------- Start Round & Role Assignment ---------- */
  function startNewGame() {
    const err = getSetupError();
    if (err) {
      showToast(err);
      return;
    }

    stopTimer();
    let { pool, remaining } = getAvailablePairs();
    if (!remaining.length) {
      // Auto reset history for selected pool so game flows effortlessly
      const poolIds = new Set(pool.map((p) => p.id));
      state.usedPairIds = state.usedPairIds.filter((id) => !poolIds.has(id));
      remaining = pool;
      showToast("Semua pasangan di topik ini sudah dimainkan — riwayat direset otomatis.");
    }

    const chosenPair = remaining[Math.floor(Math.random() * remaining.length)];
    state.usedPairIds.push(chosenPair.id);

    // Randomize which word belongs to Civilians vs Undercover
    const swap = Math.random() < 0.5;
    const civilianWord = swap ? chosenPair.b : chosenPair.a;
    const undercoverWord = swap ? chosenPair.a : chosenPair.b;

    const n = state.players.length;
    let ucCount = state.roles.uc;
    let mwCount = state.roles.mw;

    if (state.roles.mystery) {
      const maxInf = Math.max(1, n - 2);
      const combos = [];
      for (let u = 0; u <= maxInf; u++) {
        for (let m = 0; m <= maxInf - u; m++) {
          if (u + m >= 1 && u + m <= Math.ceil(n / 2.2)) {
            combos.push({ u, m });
          }
        }
      }
      if (combos.length) {
        const pick = combos[Math.floor(Math.random() * combos.length)];
        ucCount = pick.u;
        mwCount = pick.m;
      }
    }

    const rolesList = [];
    for (let i = 0; i < ucCount; i++) rolesList.push("undercover");
    for (let i = 0; i < mwCount; i++) rolesList.push("mrwhite");
    while (rolesList.length < n) rolesList.push("civilian");
    const shuffledRoles = shuffle(rolesList);

    const gamePlayers = state.players.map((name, idx) => {
      const role = shuffledRoles[idx];
      return {
        id: `p-${idx}`,
        name,
        color: avatarColorFor(name, idx),
        role,
        word: role === "civilian" ? civilianWord : role === "undercover" ? undercoverWord : null,
        alive: true,
        clue: "",
        eliminatedRound: null
      };
    });

    const roundNo = state.history.length + 1;
    const timerSec = Number(state.settings.timerSeconds) || 0;

    activeGame = {
      roundNo,
      phase: "reveal",
      category: {
        id: chosenPair.categoryId,
        name: chosenPair.categoryName,
        emoji: chosenPair.categoryEmoji,
        type: chosenPair.categoryType
      },
      pairId: chosenPair.id,
      civilianWord,
      undercoverWord,
      players: gamePlayers,
      revealIndex: 0,
      cardRevealed: false,
      describeOrder: [],
      describeIndex: 0,
      cycleNo: 1,
      timer: {
        total: timerSec,
        remaining: timerSec,
        running: false
      },
      voting: {
        mode: state.settings.votingMode,
        selectedTargetId: null,
        secretVoterIndex: 0,
        secretRevealed: false,
        secretVoters: [],
        votes: {},
        candidates: null,
        isTie: false
      },
      eliminatedPlayerId: null,
      mrWhiteGuess: "",
      mrWhiteHint: "",
      victory: null,
      mysteryActive: Boolean(state.roles.mystery)
    };

    saveState();
    playTone("flip");
    switchView("game");
  }

  function buildDescribeOrder(isFirstCycle) {
    const alive = activeGame.players.filter((p) => p.alive);
    if (!alive.length) return [];
    let eligibleStarters = alive;
    if (isFirstCycle && state.settings.mrWhiteNotFirst) {
      const nonMw = alive.filter((p) => p.role !== "mrwhite");
      if (nonMw.length) eligibleStarters = nonMw;
    }
    const starter = eligibleStarters[Math.floor(Math.random() * eligibleStarters.length)];
    const startIdx = alive.findIndex((p) => p.id === starter.id);
    const ordered = [];
    for (let i = 0; i < alive.length; i++) {
      ordered.push(alive[(startIdx + i) % alive.length].id);
    }
    return ordered;
  }

  function enterDescribePhase(isFirstCycle = false) {
    stopTimer();
    activeGame.phase = "describe";
    activeGame.describeOrder = buildDescribeOrder(isFirstCycle);
    activeGame.describeIndex = 0;
    if (!isFirstCycle) {
      activeGame.cycleNo += 1;
    }
    renderGame();
  }

  function enterDiscussPhase() {
    activeGame.phase = "discuss";
    const total = Number(state.settings.timerSeconds) || 0;
    activeGame.timer = { total, remaining: total, running: false };
    renderGame();
  }

  function enterVotePhase(candidatesIds = null) {
    stopTimer();
    const aliveIds = activeGame.players.filter((p) => p.alive).map((p) => p.id);
    activeGame.phase = "vote";
    activeGame.voting = {
      mode: state.settings.votingMode,
      selectedTargetId: null,
      secretVoterIndex: 0,
      secretRevealed: false,
      secretVoters: aliveIds,
      votes: {},
      candidates: candidatesIds,
      isTie: false
    };
    renderGame();
  }

  /* ---------- Timer ---------- */
  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (activeGame && activeGame.timer) {
      activeGame.timer.running = false;
    }
  }

  function toggleTimer() {
    if (!activeGame || activeGame.timer.total <= 0) return;
    if (activeGame.timer.running) {
      stopTimer();
      renderTimerOnly();
      return;
    }
    if (activeGame.timer.remaining <= 0) {
      activeGame.timer.remaining = activeGame.timer.total;
    }
    activeGame.timer.running = true;
    renderTimerOnly();
    timerInterval = setInterval(() => {
      if (!activeGame || activeGame.phase !== "discuss") {
        stopTimer();
        return;
      }
      activeGame.timer.remaining -= 1;
      if (activeGame.timer.remaining <= 0) {
        activeGame.timer.remaining = 0;
        stopTimer();
        playTone("timerEnd");
        showToast("Waktu diskusi habis! Saatnya eliminasi.");
      }
      renderTimerOnly();
    }, 1000);
  }

  function renderTimerOnly() {
    const disp = document.getElementById("discuss-timer-display");
    const fill = document.getElementById("discuss-timer-fill");
    const btn = document.getElementById("btn-timer-toggle");
    if (!disp || !activeGame) return;
    const { remaining, total, running } = activeGame.timer;
    const urgent = remaining > 0 && remaining <= 15;
    disp.textContent = formatTime(remaining);
    disp.classList.toggle("is-urgent", urgent || remaining === 0);
    if (fill) {
      const pct = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
      fill.style.width = `${pct}%`;
      fill.classList.toggle("is-urgent", urgent || remaining === 0);
    }
    if (btn) {
      btn.textContent = running ? "Jeda" : remaining === 0 ? "Ulangi" : "Mulai";
    }
  }

  /* ---------- Elimination & Win Conditions ---------- */
  function eliminatePlayer(playerId) {
    const target = activeGame.players.find((p) => p.id === playerId);
    if (!target || !target.alive) return;
    target.alive = false;
    target.eliminatedRound = activeGame.cycleNo;
    activeGame.eliminatedPlayerId = target.id;
    activeGame.mrWhiteGuess = "";
    activeGame.mrWhiteHint = "";
    playTone("eliminate");

    if (target.role === "mrwhite") {
      activeGame.phase = "mrwhite_guess";
      renderGame();
      return;
    }

    const win = checkVictoryCondition();
    if (win) {
      finalizeVictory(win);
    } else {
      activeGame.phase = "eliminated";
      renderGame();
    }
  }

  function checkVictoryCondition() {
    const aliveCiv = activeGame.players.filter((p) => p.alive && p.role === "civilian").length;
    const aliveUc = activeGame.players.filter((p) => p.alive && p.role === "undercover").length;
    const aliveMw = activeGame.players.filter((p) => p.alive && p.role === "mrwhite").length;

    if (aliveUc === 0 && aliveMw === 0) {
      return {
        type: "civilian",
        title: "Warga Menang!",
        subtitle: "Seluruh penyusup berhasil ditemukan dan dieliminasi."
      };
    }

    if (aliveCiv <= 1) {
      if (aliveUc > 0 && aliveMw > 0) {
        return {
          type: "infiltrator",
          title: "Penyusup Menang!",
          subtitle: "Undercover dan Mr. White berhasil bertahan hingga hanya tersisa 1 Warga."
        };
      }
      if (aliveUc > 0) {
        return {
          type: "undercover",
          title: "Undercover Menang!",
          subtitle: "Undercover berhasil menyamar hingga hanya tersisa 1 Warga."
        };
      }
      return {
        type: "mrwhite",
        title: "Mr. White Menang!",
        subtitle: "Mr. White berhasil bertahan hingga hanya tersisa 1 Warga."
      };
    }
    return null;
  }

  function finalizeVictory(winInfo, mrWhiteGuessedCorrectly = false) {
    stopTimer();
    const awarded = {};
    for (const p of activeGame.players) {
      let pts = 0;
      if (mrWhiteGuessedCorrectly) {
        if (p.id === activeGame.eliminatedPlayerId) pts = ROLE_POINTS.mrwhite;
      } else if (winInfo.type === "civilian") {
        if (p.role === "civilian") pts = ROLE_POINTS.civilian;
      } else if (winInfo.type === "undercover") {
        if (p.role === "undercover" && p.alive) pts = ROLE_POINTS.undercover;
      } else if (winInfo.type === "mrwhite") {
        if (p.role === "mrwhite" && p.alive) pts = ROLE_POINTS.mrwhite;
      } else if (winInfo.type === "infiltrator") {
        if (p.role === "undercover" && p.alive) pts = ROLE_POINTS.undercover;
        if (p.role === "mrwhite" && p.alive) pts = ROLE_POINTS.mrwhite;
      }
      awarded[p.id] = pts;

      // Update persistent leaderboard
      const key = p.name.toLowerCase();
      if (!state.scores[key]) {
        state.scores[key] = { name: p.name, points: 0, wins: 0, games: 0, lastRole: p.role };
      }
      state.scores[key].name = p.name;
      state.scores[key].games += 1;
      state.scores[key].points += pts;
      if (pts > 0) state.scores[key].wins += 1;
      state.scores[key].lastRole = p.role;
    }

    activeGame.victory = {
      ...winInfo,
      mrWhiteGuessedCorrectly,
      awardedPoints: awarded
    };
    activeGame.phase = "victory";

    state.history.unshift({
      roundNo: activeGame.roundNo,
      winnerType: winInfo.type,
      winnerLabel: winInfo.title,
      categoryName: activeGame.category.name,
      categoryEmoji: activeGame.category.emoji,
      civilianWord: activeGame.civilianWord,
      undercoverWord: activeGame.undercoverWord,
      timestamp: Date.now()
    });
    if (state.history.length > 40) state.history = state.history.slice(0, 40);

    saveState();
    playTone("win");
    renderGame();
  }

  /* ---------- View 2: Game Renderer ---------- */
  function renderGame() {
    if (!activeGame) {
      switchView("setup");
      return;
    }

    $("#game-round-pill").textContent = `Ronde ${activeGame.roundNo}`;
    const showHint = state.settings.showTopicHint || activeGame.phase === "victory";
    $("#game-topic-badge").textContent = showHint
      ? `${activeGame.category.emoji} ${activeGame.category.name}`
      : "Topik disembunyikan";

    const stepOrder = ["reveal", "describe", "discuss", "vote"];
    const currentStepIdx = activeGame.phase === "victory"
      ? 4
      : activeGame.phase === "eliminated" || activeGame.phase === "mrwhite_guess"
        ? 3
        : stepOrder.indexOf(activeGame.phase);

    $$("#phase-stepper .phase-step").forEach((el, idx) => {
      el.classList.toggle("is-active", idx === currentStepIdx);
      el.classList.toggle("is-done", idx < currentStepIdx);
    });

    const root = $("#game-stage-root");
    switch (activeGame.phase) {
      case "reveal":
        root.innerHTML = renderRevealPhase();
        break;
      case "describe":
        root.innerHTML = renderDescribePhase();
        break;
      case "discuss":
        root.innerHTML = renderDiscussPhase();
        break;
      case "vote":
        root.innerHTML = renderVotePhase();
        break;
      case "mrwhite_guess":
        root.innerHTML = renderMrWhiteGuessPhase();
        break;
      case "eliminated":
        root.innerHTML = renderEliminatedPhase();
        break;
      case "victory":
        root.innerHTML = renderVictoryPhase();
        break;
      default:
        root.innerHTML = "";
    }
  }

  function renderRevealPhase() {
    const p = activeGame.players[activeGame.revealIndex];
    const total = activeGame.players.length;
    const isSentence = activeGame.category.type === "kalimat" || (p.word && p.word.split(" ").length >= 4);

    const dots = activeGame.players.map((_, i) => `
      <span class="progress-dot ${i < activeGame.revealIndex ? "is-done" : i === activeGame.revealIndex ? "is-current" : ""}"></span>
    `).join("");

    if (!activeGame.cardRevealed) {
      return `
        <div class="game-stage-card">
          <div class="reveal-progress">${dots}</div>
          <p class="text-xs font-bold text-muted" style="text-transform:uppercase; letter-spacing:0.06em;">
            Pemain ${activeGame.revealIndex + 1} dari ${total}
          </p>
          <div class="mt-2" style="display:flex; justify-content:center;">
            <span class="avatar avatar-lg" style="background:${p.color}">${escapeHtml(getInitials(p.name))}</span>
          </div>
          <h2 class="page-title mt-1">${escapeHtml(p.name)}</h2>
          <p class="text-sm text-muted mt-1 mb-2">
            Berikan perangkat hanya kepada <strong>${escapeHtml(p.name)}</strong>. Pastikan pemain lain tidak mengintip.
          </p>
          <div class="secret-envelope">
            <span class="tag tag-neutral">Kartu Rahasia Tertutup</span>
            <p class="secret-helper">Ketuk tombol di bawah untuk melihat kata rahasiamu.</p>
            <button type="button" class="btn btn-primary btn-lg mt-1" id="btn-reveal-card">
              Lihat Kata Rahasia
            </button>
          </div>
        </div>
      `;
    }

    const isLast = activeGame.revealIndex === total - 1;
    const isMw = p.role === "mrwhite";
    const hintHtml = state.settings.showTopicHint
      ? `<span class="tag tag-neutral">${escapeHtml(activeGame.category.emoji)} Topik: ${escapeHtml(activeGame.category.name)}</span>`
      : "";

    return `
      <div class="game-stage-card">
        <div class="reveal-progress">${dots}</div>
        <p class="text-xs font-bold text-muted" style="text-transform:uppercase; letter-spacing:0.06em;">
          Giliran ${escapeHtml(p.name)} (${activeGame.revealIndex + 1}/${total})
        </p>
        <div class="secret-envelope is-revealed ${isMw ? "is-mrwhite" : ""} mt-2">
          ${hintHtml}
          ${isMw ? `
            <span class="tag tag-role-mrwhite">MR. WHITE</span>
            <div class="secret-word">Tidak Ada Kata</div>
            <p class="secret-helper">Dengarkan deskripsi pemain lain, berimprovisasilah, dan tebak kata Warga jika kamu tereliminasi.</p>
          ` : `
            <span class="tag tag-neutral">Kata Rahasiamu</span>
            <div class="secret-word ${isSentence ? "is-sentence" : ""}">${escapeHtml(p.word)}</div>
            <p class="secret-helper">Kamu tidak tahu apakah dirimu Warga atau Undercover. Ingat baik-baik dan deskripsikan tanpa terlalu gamblang.</p>
          `}
        </div>
        <button type="button" class="btn btn-dark btn-lg" id="btn-next-reveal">
          ${isLast ? "Selesai & Mulai Deskripsi" : "Sudah Ingat, Oper Perangkat"}
        </button>
      </div>
    `;
  }

  function renderRolesSummaryBadges() {
    if (activeGame.mysteryActive) {
      return `<span class="tag tag-neutral">Jumlah penyusup: Misteri</span>`;
    }
    const uc = activeGame.players.filter((p) => p.alive && p.role === "undercover").length;
    const mw = activeGame.players.filter((p) => p.alive && p.role === "mrwhite").length;
    const civ = activeGame.players.filter((p) => p.alive && p.role === "civilian").length;
    return `
      <div class="row" style="justify-content:center;">
        <span class="tag tag-role-civilian">Warga: ${civ}</span>
        <span class="tag tag-role-undercover">Undercover: ${uc}</span>
        <span class="tag tag-role-mrwhite">Mr. White: ${mw}</span>
      </div>
    `;
  }

  function renderDescribePhase() {
    const orderIds = activeGame.describeOrder;
    const currentId = orderIds[activeGame.describeIndex];
    const currentPlayer = activeGame.players.find((p) => p.id === currentId);
    const isLastSpeaker = activeGame.describeIndex >= orderIds.length - 1;

    const cardsHtml = orderIds.map((id, idx) => {
      const p = activeGame.players.find((pl) => pl.id === id);
      const isCur = idx === activeGame.describeIndex;
      const isDone = idx < activeGame.describeIndex;
      const clueInput = state.settings.clueNotes ? `
        <input type="text" class="input" style="padding:0.42rem 0.65rem; font-size:0.84rem;"
          data-clue-input="${escapeHtml(p.id)}"
          value="${escapeHtml(p.clue)}"
          placeholder="Clue singkat (opsional)..." />
      ` : "";
      return `
        <div class="player-card ${isCur ? "is-current" : isDone ? "is-spoken" : ""}">
          <div class="player-card-head">
            <div class="player-card-id">
              <span class="avatar" style="background:${p.color}">${escapeHtml(getInitials(p.name))}</span>
              <span class="player-card-name">${idx + 1}. ${escapeHtml(p.name)}</span>
            </div>
            <span class="tag ${isCur ? "tag-custom" : isDone ? "tag-kata" : "tag-neutral"}">
              ${isCur ? "Giliran" : isDone ? "Selesai" : "Menunggu"}
            </span>
          </div>
          ${clueInput}
        </div>
      `;
    }).join("");

    return `
      <div class="game-stage-card">
        <div class="row-between mb-2">
          <span class="tag tag-neutral">Putaran Deskripsi #${activeGame.cycleNo}</span>
          ${renderRolesSummaryBadges()}
        </div>

        <div class="spotlight-box">
          <p class="text-xs font-bold" style="color:var(--accent); text-transform:uppercase; letter-spacing:0.06em;">
            ${activeGame.describeIndex === 0 ? "Mulai Duluan!" : `Urutan ${activeGame.describeIndex + 1} dari ${orderIds.length}`}
          </p>
          <div class="spotlight-name">${escapeHtml(currentPlayer ? currentPlayer.name : "")}</div>
          <p class="text-sm text-muted mt-1">
            Berikan 1 kata atau frasa singkat yang menggambarkan kata rahasiamu.
          </p>
          <div class="row mt-2" style="justify-content:center;">
            ${activeGame.describeIndex > 0 ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-prev-speaker">Sebelumnya</button>` : ""}
            <button type="button" class="btn btn-primary" id="btn-next-speaker">
              ${isLastSpeaker ? "Selesai & Masuk Diskusi" : "Giliran Berikutnya"}
            </button>
          </div>
        </div>

        <div class="turn-list">${cardsHtml}</div>

        <div class="row-between">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-open-peek">
            Ada yang lupa kata?
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-skip-to-discuss">
            Langsung ke Diskusi
          </button>
        </div>
      </div>
    `;
  }

  function renderDiscussPhase() {
    const alive = activeGame.players.filter((p) => p.alive);
    const dead = activeGame.players.filter((p) => !p.alive);

    const timerHtml = activeGame.timer.total > 0 ? `
      <div class="timer-panel">
        <div class="timer-display ${activeGame.timer.remaining <= 15 && activeGame.timer.remaining > 0 ? "is-urgent" : ""}" id="discuss-timer-display">
          ${formatTime(activeGame.timer.remaining)}
        </div>
        <div class="timer-bar">
          <div class="timer-bar-fill" id="discuss-timer-fill" style="width:${(activeGame.timer.remaining / activeGame.timer.total) * 100}%"></div>
        </div>
        <div class="timer-controls">
          <button type="button" class="btn btn-dark btn-sm" id="btn-timer-toggle">
            ${activeGame.timer.running ? "Jeda" : "Mulai"}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-timer-plus30">+30d</button>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-timer-reset">Reset</button>
        </div>
      </div>
    ` : "";

    const aliveCards = alive.map((p) => `
      <div class="player-card">
        <div class="player-card-head">
          <div class="player-card-id">
            <span class="avatar" style="background:${p.color}">${escapeHtml(getInitials(p.name))}</span>
            <span class="player-card-name">${escapeHtml(p.name)}</span>
          </div>
          <span class="tag tag-kata">Aktif</span>
        </div>
        ${p.clue ? `<div class="clue-badge">“${escapeHtml(p.clue)}”</div>` : ""}
      </div>
    `).join("");

    const deadHtml = dead.length ? `
      <div class="divider"></div>
      <div style="text-align:left;">
        <p class="text-xs font-bold text-muted mb-1" style="text-transform:uppercase; letter-spacing:0.05em;">Sudah Tereliminasi</p>
        <div class="row">
          ${dead.map((p) => `
            <span class="tag tag-role-${p.role}">
              ${escapeHtml(p.name)} — ${ROLE_LABELS[p.role]}
            </span>
          `).join("")}
        </div>
      </div>
    ` : "";

    return `
      <div class="game-stage-card">
        <div class="row-between mb-2">
          <span class="tag tag-neutral">Fase Diskusi • Putaran #${activeGame.cycleNo}</span>
          ${renderRolesSummaryBadges()}
        </div>

        <h2 class="page-title" style="font-size:1.65rem;">Diskusikan Siapa Penyusupnya!</h2>
        <p class="text-sm text-muted mt-1 mb-2">
          Bandingkan setiap deskripsi dan cari siapa yang memiliki kata berbeda atau tampak berimprovisasi.
        </p>

        ${timerHtml}

        <div class="turn-list">${aliveCards}</div>

        <div class="row" style="justify-content:center; margin-top:1.25rem;">
          <button type="button" class="btn btn-secondary" id="btn-extra-describe">
            Tambah Putaran Deskripsi
          </button>
          <button type="button" class="btn btn-primary btn-lg" id="btn-go-vote">
            Lanjut ke Eliminasi
          </button>
        </div>

        <div class="mt-2">
          <button type="button" class="btn btn-ghost btn-sm" id="btn-open-peek">
            Ada yang lupa kata?
          </button>
        </div>

        ${deadHtml}
      </div>
    `;
  }

  function renderVotePhase() {
    const voting = activeGame.voting;
    const alive = activeGame.players.filter((p) => p.alive);
    const candidates = voting.candidates
      ? alive.filter((p) => voting.candidates.includes(p.id))
      : alive;

    if (voting.mode === "secret") {
      const voterId = voting.secretVoters[voting.secretVoterIndex];
      const voter = activeGame.players.find((p) => p.id === voterId);

      if (voting.isTie) {
        return `
          <div class="game-stage-card">
            <span class="tag tag-kalimat">Hasil Voting Seri!</span>
            <h2 class="page-title mt-1" style="font-size:1.65rem;">Suara Terbagi Rata</h2>
            <p class="text-sm text-muted mt-1 mb-2">
              Pemain dengan suara terbanyak yang sama: <strong>${candidates.map((c) => escapeHtml(c.name)).join(", ")}</strong>.
            </p>
            <div class="row" style="justify-content:center;">
              <button type="button" class="btn btn-secondary" id="btn-back-to-discuss">Diskusi Lagi</button>
              <button type="button" class="btn btn-primary" id="btn-revote-tie">Voting Ulang Kandidat Seri</button>
            </div>
          </div>
        `;
      }

      if (!voting.secretRevealed) {
        return `
          <div class="game-stage-card">
            <span class="tag tag-neutral">Voting Rahasia (${voting.secretVoterIndex + 1}/${voting.secretVoters.length})</span>
            <div class="mt-2" style="display:flex; justify-content:center;">
              <span class="avatar avatar-lg" style="background:${voter.color}">${escapeHtml(getInitials(voter.name))}</span>
            </div>
            <h2 class="page-title mt-1">${escapeHtml(voter.name)}</h2>
            <p class="text-sm text-muted mt-1 mb-2">
              Berikan perangkat kepada <strong>${escapeHtml(voter.name)}</strong> untuk memberikan suara secara rahasia.
            </p>
            <button type="button" class="btn btn-primary btn-lg" id="btn-open-secret-vote">
              Buka Surat Suara
            </button>
            <div class="mt-2">
              <button type="button" class="btn btn-ghost btn-sm" id="btn-switch-quick-vote">
                Ganti ke Voting Cepat (Host)
              </button>
            </div>
          </div>
        `;
      }

      const validTargets = candidates.filter((c) => c.id !== voter.id);
      return `
        <div class="game-stage-card">
          <span class="tag tag-neutral">Pilih 1 pemain untuk dieliminasi</span>
          <h2 class="page-title mt-1" style="font-size:1.6rem;">Suara ${escapeHtml(voter.name)}</h2>
          <p class="text-sm text-muted mt-1">Kamu tidak dapat memilih dirimu sendiri.</p>
          <div class="vote-grid">
            ${validTargets.map((c) => `
              <button type="button" class="vote-card" data-cast-secret-vote="${escapeHtml(c.id)}">
                <span class="avatar avatar-lg" style="background:${c.color}">${escapeHtml(getInitials(c.name))}</span>
                <span class="font-bold">${escapeHtml(c.name)}</span>
                ${c.clue ? `<span class="text-xs text-muted">“${escapeHtml(c.clue)}”</span>` : ""}
              </button>
            `).join("")}
          </div>
        </div>
      `;
    }

    // Quick Host Voting
    const selId = voting.selectedTargetId;
    const selPlayer = candidates.find((c) => c.id === selId);
    return `
      <div class="game-stage-card">
        <div class="row-between mb-1">
          <span class="tag tag-neutral">Voting Cepat (Host)</span>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-switch-secret-vote">
            Pakai Voting Rahasia
          </button>
        </div>
        <h2 class="page-title" style="font-size:1.65rem;">Siapa yang Dieliminasi?</h2>
        <p class="text-sm text-muted mt-1">
          Lakukan voting bersama di ruangan, lalu ketuk pemain dengan suara terbanyak.
        </p>

        <div class="vote-grid">
          ${candidates.map((c) => `
            <button type="button" class="vote-card ${selId === c.id ? "is-selected" : ""}" data-select-vote="${escapeHtml(c.id)}">
              <span class="avatar avatar-lg" style="background:${c.color}">${escapeHtml(getInitials(c.name))}</span>
              <span class="font-bold">${escapeHtml(c.name)}</span>
              ${c.clue ? `<span class="text-xs text-muted">“${escapeHtml(c.clue)}”</span>` : ""}
            </button>
          `).join("")}
        </div>

        <div class="row" style="justify-content:center;">
          <button type="button" class="btn btn-secondary" id="btn-back-to-discuss">Kembali Diskusi</button>
          <button type="button" class="btn btn-primary btn-lg" id="btn-confirm-eliminate" ${selPlayer ? "" : "disabled"}>
            ${selPlayer ? `Eliminasi ${escapeHtml(selPlayer.name)}` : "Pilih Pemain"}
          </button>
        </div>
      </div>
    `;
  }

  function renderMrWhiteGuessPhase() {
    const mw = activeGame.players.find((p) => p.id === activeGame.eliminatedPlayerId);
    const hasSubmitted = Boolean(activeGame.mrWhiteGuess);
    return `
      <div class="game-stage-card">
        <span class="tag tag-role-mrwhite">Kesempatan Terakhir!</span>
        <div class="mt-2" style="display:flex; justify-content:center;">
          <span class="avatar avatar-lg" style="background:${mw.color}">${escapeHtml(getInitials(mw.name))}</span>
        </div>
        <h2 class="page-title mt-1">${escapeHtml(mw.name)} adalah Mr. White!</h2>
        <p class="text-sm text-muted mt-1 mb-2" style="max-width:46ch; margin-left:auto; margin-right:auto;">
          Satu kesempatan emas: tebak kata rahasia <strong>Warga</strong> dengan benar untuk langsung memenangkan permainan (+6 poin)!
        </p>

        ${!hasSubmitted ? `
          <form id="form-mw-guess" style="max-width:420px; margin:0 auto;" class="stack-sm">
            <label for="input-mw-guess" class="sr-only">Tebakan kata Warga</label>
            <input type="text" id="input-mw-guess" class="input" style="text-align:center; font-size:1.05rem; font-weight:700;"
              placeholder="Ketik tebakan kata Warga..." autocomplete="off" required />
            <button type="submit" class="btn btn-primary btn-lg btn-block">Cek Tebakan</button>
          </form>
        ` : `
          <div class="secret-envelope is-revealed is-mrwhite" style="max-width:460px;">
            <span class="text-xs font-bold text-muted" style="text-transform:uppercase;">Tebakan Mr. White</span>
            <div class="secret-word" style="font-size:1.45rem;">“${escapeHtml(activeGame.mrWhiteGuess)}”</div>
            <p class="secret-helper">
              ${escapeHtml(activeGame.mrWhiteHint)}
            </p>
            <div class="row mt-1" style="justify-content:center;">
              <button type="button" class="btn btn-civilian" id="btn-mw-accept">Tim Anggap Benar (Menang!)</button>
              <button type="button" class="btn btn-secondary" id="btn-mw-reject">Salah, Lanjutkan Game</button>
            </div>
          </div>
          <p class="text-xs text-muted">Catatan: Kata asli Warga tidak ditampilkan agar permainan tetap bisa lanjut bila tebakan salah.</p>
        `}
      </div>
    `;
  }

  function renderEliminatedPhase() {
    const p = activeGame.players.find((pl) => pl.id === activeGame.eliminatedPlayerId);
    const aliveCount = activeGame.players.filter((pl) => pl.alive).length;
    return `
      <div class="game-stage-card">
        <span class="tag tag-neutral">Hasil Eliminasi</span>
        <div class="mt-2" style="display:flex; justify-content:center;">
          <span class="avatar avatar-lg" style="background:${p.color}">${escapeHtml(getInitials(p.name))}</span>
        </div>
        <h2 class="page-title mt-1">${escapeHtml(p.name)} Keluar</h2>
        <div class="mt-2 mb-2">
          <span class="tag tag-role-${p.role}" style="font-size:0.95rem; padding:0.4rem 1rem;">
            Ternyata ${escapeHtml(p.name)} adalah ${ROLE_LABELS[p.role]}
          </span>
        </div>
        <p class="text-sm text-muted mb-2">
          Permainan belum berakhir — masih ada <strong>${aliveCount} pemain</strong> bertahan di meja.
        </p>
        <div class="mb-2">${renderRolesSummaryBadges()}</div>
        <button type="button" class="btn btn-primary btn-lg" id="btn-next-cycle">
          Lanjut Putaran Deskripsi Berikutnya
        </button>
      </div>
    `;
  }

  function renderVictoryPhase() {
    const v = activeGame.victory;
    const bannerClass = v.type === "civilian"
      ? "is-civilian"
      : v.type === "mrwhite"
        ? "is-mrwhite"
        : "is-undercover";

    const rowsHtml = activeGame.players.map((p) => {
      const pts = v.awardedPoints[p.id] || 0;
      return `
        <tr>
          <td>
            <div class="player-card-id">
              <span class="avatar" style="background:${p.color}">${escapeHtml(getInitials(p.name))}</span>
              <span class="font-bold">${escapeHtml(p.name)}</span>
            </div>
          </td>
          <td><span class="tag tag-role-${p.role}">${ROLE_LABELS[p.role]}</span></td>
          <td class="text-sm text-muted">${p.alive ? "Bertahan" : `Keluar (P${p.eliminatedRound || 1})`}</td>
          <td class="pts-pill" style="text-align:right;">${pts > 0 ? `+${pts}` : "0"}</td>
        </tr>
      `;
    }).join("");

    return `
      <div class="game-stage-card">
        <div class="victory-banner ${bannerClass}">
          <span class="tag tag-neutral mb-1">Ronde ${activeGame.roundNo} Selesai</span>
          <h2 class="victory-title">${escapeHtml(v.title)}</h2>
          <p class="text-sm mt-1" style="color:var(--ink-secondary);">${escapeHtml(v.subtitle)}</p>
        </div>

        <div class="words-reveal">
          <div class="word-reveal-box">
            <span class="tag tag-role-civilian">Kata Warga</span>
            <div class="word-reveal-value">${escapeHtml(activeGame.civilianWord)}</div>
          </div>
          <div class="word-reveal-box">
            <span class="tag tag-role-undercover">Kata Undercover</span>
            <div class="word-reveal-value">${escapeHtml(activeGame.undercoverWord)}</div>
          </div>
        </div>

        <p class="text-xs text-muted mb-2">
          Topik: <strong>${escapeHtml(activeGame.category.emoji)} ${escapeHtml(activeGame.category.name)}</strong>
        </p>

        <div class="table-scroll mb-2">
          <table class="reveal-table">
            <thead>
              <tr>
                <th>Pemain</th>
                <th>Peran</th>
                <th>Status</th>
                <th style="text-align:right;">Poin</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div class="row mt-2" style="justify-content:center;">
          <button type="button" class="btn btn-primary btn-lg" id="btn-play-again">
            Main Lagi (Topik Sama)
          </button>
          <button type="button" class="btn btn-secondary btn-lg" id="btn-change-topic-after">
            Ganti Topik
          </button>
          <button type="button" class="btn btn-ghost" id="btn-view-scores-after">
            Lihat Papan Skor
          </button>
        </div>
      </div>
    `;
  }

  /* ---------- View 3: Topic & Category Manager ---------- */
  function renderTopicsManager() {
    updateNavBadge();
    $$("#topics-type-filters .filter-pill").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-type") === topicsTypeFilter);
    });
    $("#btn-toggle-spoilers").textContent = showSpoilers
      ? "Sembunyikan Contoh Kata"
      : "Tampilkan Contoh Kata";

    const q = normalizeText(topicsSearch);
    const list = state.categories.filter((c) => {
      if (topicsTypeFilter === "kata" && c.type !== "kata") return false;
      if (topicsTypeFilter === "kalimat" && c.type !== "kalimat") return false;
      if (topicsTypeFilter === "custom" && c.builtin) return false;
      if (q) {
        const hay = normalizeText(`${c.name} ${c.description}`);
        return hay.includes(q);
      }
      return true;
    });

    const selectedSet = new Set(state.selectedCategoryIds);
    const usedSet = new Set(state.usedPairIds);
    const grid = $("#category-grid");

    if (!list.length) {
      grid.innerHTML = `
        <div class="card empty-state" style="grid-column:1/-1;">
          <p class="empty-state-title">Tidak ada topik yang cocok</p>
          <p class="text-sm">Coba ubah filter pencarian atau buat topik kustom baru untuk tim Anda.</p>
          <button type="button" class="btn btn-primary mt-2" data-open-new-cat>+ Buat Topik Baru</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map((cat) => {
      const isSel = selectedSet.has(cat.id);
      const total = (cat.pairs || []).length;
      const left = (cat.pairs || []).filter((p) => !usedSet.has(p.id)).length;
      const sample = (cat.pairs || []).slice(0, 2);
      const sampleHtml = sample.length
        ? sample.map((p) => `<div class="text-xs text-muted ${showSpoilers ? "" : "is-spoiled-blur"}">${escapeHtml(p.a)} ↔ ${escapeHtml(p.b)}</div>`).join("")
        : `<div class="text-xs text-muted">Belum ada pasangan kata/kalimat</div>`;

      return `
        <article class="cat-card ${isSel ? "is-selected" : ""}">
          <div class="cat-card-top">
            <div class="cat-identity">
              <div class="cat-emoji-tile">${escapeHtml(cat.emoji)}</div>
              <div style="min-width:0;">
                <h3 class="cat-name">${escapeHtml(cat.name)}</h3>
                <div class="row mt-1" style="gap:0.3rem;">
                  <span class="tag ${cat.type === "kalimat" ? "tag-kalimat" : "tag-kata"}">${cat.type === "kalimat" ? "Kalimat" : "Kata"}</span>
                  ${!cat.builtin ? `<span class="tag tag-custom">Kustom</span>` : ""}
                </div>
              </div>
            </div>
          </div>

          <p class="cat-desc">${escapeHtml(cat.description || "Paket topik untuk permainan Undercover tim.")}</p>

          <div class="stack-sm" style="padding:0.55rem 0.7rem; border-radius:var(--radius-sm); background:var(--bg-subtle); border:1px solid var(--border);">
            <span class="text-xs font-bold text-muted">Contoh isi ${showSpoilers ? "" : "(tersembunyi)"}</span>
            ${sampleHtml}
          </div>

          <div class="cat-stats">
            <span>${total} pasangan</span>
            <span>${left} belum dimainkan</span>
          </div>

          <div class="cat-actions">
            <button type="button" class="btn ${isSel ? "btn-primary" : "btn-secondary"} btn-sm" style="flex:1;" data-toggle-cat-manager="${escapeHtml(cat.id)}">
              ${isSel ? "✓ Aktif di Game" : "Pakai Topik"}
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-edit-cat="${escapeHtml(cat.id)}">
              Kelola Isi
            </button>
          </div>
        </article>
      `;
    }).join("");
  }

  /* ---------- Category Editor Modal ---------- */
  function openCategoryEditor(catId = null) {
    editorCategoryId = catId;
    const isNew = !catId;
    editorShowPairs = isNew || showSpoilers;

    if (isNew) {
      editorTempEmoji = "🚀";
      $("#modal-cat-title").textContent = "Buat Topik / Kategori Baru";
      $("#modal-cat-subtitle").textContent = "Tambahkan nama topik, pilih tipe Kata atau Kalimat, lalu isi daftar pasangan.";
      renderNewCategoryModalBody();
      $("#modal-category-footer").innerHTML = `
        <button type="button" class="btn btn-secondary" data-close-modal="modal-category">Batal</button>
        <button type="button" class="btn btn-primary" id="btn-save-new-cat">Simpan Topik</button>
      `;
      openModal("modal-category");
      return;
    }

    const cat = state.categories.find((c) => c.id === catId);
    if (!cat) return;
    editorTempEmoji = cat.emoji;
    $("#modal-cat-title").textContent = `${cat.emoji} ${cat.name}`;
    $("#modal-cat-subtitle").textContent = cat.builtin
      ? "Topik bawaan — Anda bisa menambah pasangan baru atau mereset ke bawaan."
      : "Topik kustom — bebas ubah nama, tipe, dan seluruh pasangan.";
    renderExistingCategoryModalBody(cat);
    $("#modal-category-footer").innerHTML = `
      ${!cat.builtin
        ? `<button type="button" class="btn btn-danger-soft btn-sm" id="btn-delete-cat" style="margin-right:auto;">Hapus Topik</button>`
        : `<button type="button" class="btn btn-ghost btn-sm" id="btn-restore-builtin-cat" style="margin-right:auto;">Reset Isi Bawaan</button>`}
      <button type="button" class="btn btn-secondary btn-sm" id="btn-cat-reset-used">Reset Riwayat</button>
      <button type="button" class="btn btn-primary" data-close-modal="modal-category">Selesai</button>
    `;
    openModal("modal-category");
  }

  function renderEmojiPickerHtml(activeEmoji) {
    return `
      <div class="emoji-grid" id="editor-emoji-grid">
        ${CATEGORY_EMOJIS.map((em) => `
          <button type="button" class="emoji-btn ${em === activeEmoji ? "is-active" : ""}" data-pick-emoji="${em}">${em}</button>
        `).join("")}
      </div>
    `;
  }

  function renderNewCategoryModalBody() {
    $("#modal-category-body").innerHTML = `
      <div class="stack-md">
        <div>
          <label class="field-label" for="new-cat-name">Nama Topik / Kategori</label>
          <input type="text" id="new-cat-name" class="input" placeholder="Contoh: Istilah Proyek Alpha / Kebiasaan Tim" maxlength="40" />
        </div>
        <div class="settings-grid" style="margin-top:0;">
          <div>
            <label class="field-label" for="new-cat-type">Tipe Isi</label>
            <select id="new-cat-type" class="select">
              <option value="kata">Kata / Frasa Singkat</option>
              <option value="kalimat">Kalimat / Situasi</option>
            </select>
          </div>
          <div>
            <label class="field-label" for="new-cat-desc">Deskripsi Singkat</label>
            <input type="text" id="new-cat-desc" class="input" placeholder="Opsional..." maxlength="100" />
          </div>
        </div>
        <div>
          <span class="field-label">Pilih Ikon</span>
          ${renderEmojiPickerHtml(editorTempEmoji)}
        </div>
        <div>
          <label class="field-label" for="new-cat-bulk">Pasangan Awal (opsional, 1 baris = 1 pasangan)</label>
          <textarea id="new-cat-bulk" class="textarea" placeholder="Sprint planning | Retrospective&#10;Deploy hari Jumat | Hotfix tengah malam&#10;Meeting tanpa agenda | Chat panjang di grup"></textarea>
          <p class="field-hint">Pisahkan kata Warga dan Undercover dengan tanda <code>|</code>, <code>;</code>, atau <code> - </code>. Anda juga bisa menambah satu per satu setelah disimpan.</p>
        </div>
      </div>
    `;
  }

  function renderExistingCategoryModalBody(cat) {
    const isCustom = !cat.builtin;
    const pairs = cat.pairs || [];
    const pairsHtml = pairs.length
      ? pairs.map((p) => `
          <div class="pair-row">
            <span class="text-sm font-bold ${editorShowPairs ? "" : "is-spoiled-blur"}">${escapeHtml(p.a)}</span>
            <span class="pair-sep">↔</span>
            <span class="text-sm font-bold ${editorShowPairs ? "" : "is-spoiled-blur"}">${escapeHtml(p.b)}</span>
            <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger); padding:0.2rem 0.5rem;" data-delete-pair="${escapeHtml(p.id)}" aria-label="Hapus pasangan">Hapus</button>
          </div>
        `).join("")
      : `<p class="text-sm text-muted">Belum ada pasangan. Tambahkan pasangan pertama di atas!</p>`;

    $("#modal-category-body").innerHTML = `
      ${isCustom ? `
        <div class="card" style="padding:1rem; background:var(--bg-subtle); box-shadow:none;">
          <div class="stack-sm">
            <div class="settings-grid" style="margin-top:0;">
              <div>
                <label class="field-label" for="edit-cat-name">Nama Topik</label>
                <input type="text" id="edit-cat-name" class="input" value="${escapeHtml(cat.name)}" maxlength="40" />
              </div>
              <div>
                <label class="field-label" for="edit-cat-type">Tipe</label>
                <select id="edit-cat-type" class="select">
                  <option value="kata" ${cat.type === "kata" ? "selected" : ""}>Kata / Frasa</option>
                  <option value="kalimat" ${cat.type === "kalimat" ? "selected" : ""}>Kalimat / Situasi</option>
                </select>
              </div>
            </div>
            <div>
              <label class="field-label" for="edit-cat-desc">Deskripsi</label>
              <input type="text" id="edit-cat-desc" class="input" value="${escapeHtml(cat.description || "")}" maxlength="100" />
            </div>
            <div>
              <span class="field-label">Ikon</span>
              ${renderEmojiPickerHtml(editorTempEmoji)}
            </div>
            <div style="display:flex; justify-content:flex-end;">
              <button type="button" class="btn btn-dark btn-sm" id="btn-update-cat-meta">Simpan Perubahan Info</button>
            </div>
          </div>
        </div>
      ` : ""}

      <div>
        <span class="field-label">Tambah 1 Pasangan ${cat.type === "kalimat" ? "Kalimat" : "Kata"}</span>
        <form id="form-add-pair" class="stack-sm">
          <div class="settings-grid" style="margin-top:0;">
            <input type="text" id="input-pair-a" class="input" placeholder="Kata/kalimat A..." required maxlength="90" />
            <input type="text" id="input-pair-b" class="input" placeholder="Kata/kalimat B (serupa)..." required maxlength="90" />
          </div>
          <div class="row-between">
            <span class="text-xs text-muted">Arah A/B diacak otomatis setiap ronde.</span>
            <button type="submit" class="btn btn-primary btn-sm">+ Tambah Pasangan</button>
          </div>
        </form>
      </div>

      <div>
        <label class="field-label" for="input-bulk-pairs">Tambah Banyak Sekaligus</label>
        <textarea id="input-bulk-pairs" class="textarea" style="min-height:76px;" placeholder="Baris 1: Kata A | Kata B&#10;Baris 2: Kalimat A | Kalimat B"></textarea>
        <div class="row-between mt-1">
          <span class="text-xs text-muted">Pemisah: <code>|</code>, <code>;</code>, atau <code> - </code></span>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-add-bulk-pairs">Import Baris</button>
        </div>
      </div>

      <div class="divider" style="margin:0.4rem 0;"></div>

      <div>
        <div class="row-between mb-1">
          <span class="field-label" style="margin:0;">Daftar Pasangan (${pairs.length})</span>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-editor-toggle-blur">
            ${editorShowPairs ? "Sembunyikan (Anti-Spoiler)" : "Tampilkan Isi"}
          </button>
        </div>
        <div style="max-height:260px; overflow-y:auto; padding-right:0.2rem;">
          ${pairsHtml}
        </div>
      </div>
    `;
  }

  /* ---------- View 4: Scores & History Renderer ---------- */
  function renderScores() {
    const entries = Object.values(state.scores).sort((a, b) => b.points - a.points || b.wins - a.wins);
    const lbRoot = $("#leaderboard-root");

    if (!entries.length) {
      lbRoot.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">Belum ada skor tercatat</p>
          <p class="text-sm">Mainkan minimal satu ronde untuk mulai mengisi papan skor tim.</p>
        </div>
      `;
    } else {
      lbRoot.innerHTML = `
        <div class="table-scroll">
          <table class="reveal-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Pemain</th>
                <th>Main</th>
                <th>Menang</th>
                <th>Peran Terakhir</th>
                <th style="text-align:right;">Total Poin</th>
              </tr>
            </thead>
            <tbody>
              ${entries.map((e, idx) => `
                <tr>
                  <td class="font-bold tabular">${idx + 1}</td>
                  <td>
                    <div class="player-card-id">
                      <span class="avatar" style="background:${avatarColorFor(e.name, idx)}">${escapeHtml(getInitials(e.name))}</span>
                      <span class="font-bold">${escapeHtml(e.name)}</span>
                    </div>
                  </td>
                  <td class="tabular text-muted">${e.games}</td>
                  <td class="tabular text-muted">${e.wins}</td>
                  <td><span class="tag tag-role-${e.lastRole || "civilian"}">${ROLE_LABELS[e.lastRole] || "Warga"}</span></td>
                  <td class="pts-pill" style="text-align:right; font-size:1.05rem;">${e.points}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    const histRoot = $("#history-root");
    if (!state.history.length) {
      histRoot.innerHTML = `<p class="text-sm text-muted">Belum ada riwayat ronde selesai.</p>`;
    } else {
      histRoot.innerHTML = state.history.map((h) => `
        <div class="history-item">
          <div>
            <div class="row" style="gap:0.4rem;">
              <span class="font-bold">Ronde ${h.roundNo}</span>
              <span class="tag ${h.winnerType === "civilian" ? "tag-role-civilian" : h.winnerType === "mrwhite" ? "tag-role-mrwhite" : "tag-role-undercover"}">
                ${escapeHtml(h.winnerLabel)}
              </span>
            </div>
            <div class="text-xs text-muted mt-1">
              ${escapeHtml(h.categoryEmoji)} ${escapeHtml(h.categoryName)} • ${escapeHtml(formatTimestamp(h.timestamp))}
            </div>
          </div>
          <div class="text-xs" style="text-align:right;">
            <div><strong>Warga:</strong> ${escapeHtml(h.civilianWord)}</div>
            <div><strong>Undercover:</strong> ${escapeHtml(h.undercoverWord)}</div>
          </div>
        </div>
      `).join("");
    }
  }

  /* ---------- Export / Import JSON ---------- */
  function exportCustomTopics() {
    const custom = state.categories.filter((c) => !c.builtin);
    if (!custom.length) {
      showToast("Belum ada topik kustom untuk diexport.");
      return;
    }
    const payload = JSON.stringify(custom, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "undercover-topik-tim.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`${custom.length} topik kustom berhasil diexport!`);
  }

  function importTopicsFromJsonText(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      showToast("Format JSON tidak valid. Periksa kembali isinya.");
      return false;
    }
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    let added = 0;
    for (const item of arr) {
      if (!item || typeof item.name !== "string" || !item.name.trim()) continue;
      const validPairs = Array.isArray(item.pairs)
        ? item.pairs
            .filter((p) => p && typeof p.a === "string" && typeof p.b === "string" && p.a.trim() && p.b.trim())
            .map((p) => ({ id: uid("pair"), a: p.a.trim(), b: p.b.trim() }))
        : [];
      const newCat = {
        id: uid("cat"),
        name: item.name.trim().slice(0, 40),
        emoji: typeof item.emoji === "string" && item.emoji.trim() ? item.emoji.trim().slice(0, 4) : "🎯",
        type: item.type === "kalimat" ? "kalimat" : "kata",
        description: typeof item.description === "string" ? item.description.trim().slice(0, 100) : "Diimport dari JSON.",
        builtin: false,
        pairs: validPairs
      };
      state.categories.unshift(newCat);
      if (!state.selectedCategoryIds.includes(newCat.id)) {
        state.selectedCategoryIds.push(newCat.id);
      }
      added++;
    }
    if (!added) {
      showToast("Tidak ditemukan topik valid di dalam JSON.");
      return false;
    }
    saveState();
    showToast(`${added} topik berhasil diimport & diaktifkan!`);
    renderTopicsManager();
    renderSetup();
    return true;
  }

  /* ---------- Event Wiring ---------- */
  function bindEvents() {
    // Navigation
    $$(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nav = btn.getAttribute("data-nav");
        if (nav === "setup" && activeGame && activeGame.phase !== "victory" && currentView !== "game") {
          switchView("game");
          return;
        }
        switchView(nav);
      });
    });

    $("#btn-brand-home").addEventListener("click", () => switchView("setup"));
    $("#btn-setup-manage-topics").addEventListener("click", () => switchView("topics"));
    $("#btn-create-topic-shortcut").addEventListener("click", () => openCategoryEditor(null));

    // Theme & Sound
    $("#btn-theme-toggle").addEventListener("click", () => {
      state.theme = state.theme === "light" ? "dark" : "light";
      applyThemeAndSound();
      saveState();
    });

    $("#btn-sound-toggle").addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      applyThemeAndSound();
      saveState();
      if (state.soundEnabled) playTone("click");
    });

    // Add Player
    $("#form-add-player").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#input-player-name");
      const name = input.value.trim();
      if (!name) return;
      if (state.players.length >= 20) {
        showToast("Maksimal 20 pemain.");
        return;
      }
      if (state.players.some((p) => p.toLowerCase() === name.toLowerCase())) {
        showToast(`Nama "${name}" sudah ada di daftar.`);
        return;
      }
      state.players.push(name);
      input.value = "";
      playTone("click");
      saveState();
      renderSetup();
    });

    $("#player-chips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-player]");
      if (!btn) return;
      const idx = Number(btn.getAttribute("data-remove-player"));
      state.players.splice(idx, 1);
      saveState();
      renderSetup();
    });

    $("#btn-clear-players").addEventListener("click", () => {
      if (!state.players.length) return;
      askConfirm("Hapus Semua Pemain?", "Daftar pemain saat ini akan dikosongkan. Skor lama tetap tersimpan.", () => {
        state.players = [];
        saveState();
        renderSetup();
      }, "Hapus Semua");
    });

    $("#btn-bulk-players").addEventListener("click", () => {
      $("#textarea-bulk-players").value = "";
      openModal("modal-bulk-players");
      setTimeout(() => $("#textarea-bulk-players").focus(), 60);
    });

    $("#btn-confirm-bulk-players").addEventListener("click", () => {
      const raw = $("#textarea-bulk-players").value;
      const names = raw.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
      let added = 0;
      for (const name of names) {
        if (state.players.length >= 20) break;
        if (!state.players.some((p) => p.toLowerCase() === name.toLowerCase())) {
          state.players.push(name.slice(0, 24));
          added++;
        }
      }
      saveState();
      closeModal("modal-bulk-players");
      renderSetup();
      showToast(`${added} pemain berhasil ditambahkan.`);
    });

    // Roles
    $("#btn-auto-roles").addEventListener("click", () => {
      const sug = suggestedRoles(state.players.length);
      state.roles.uc = sug.uc;
      state.roles.mw = sug.mw;
      playTone("click");
      saveState();
      renderSetup();
      showToast("Komposisi peran disesuaikan otomatis.");
    });

    $("#btn-uc-dec").addEventListener("click", () => { state.roles.uc = Math.max(0, state.roles.uc - 1); clampRoles(); saveState(); renderSetup(); });
    $("#btn-uc-inc").addEventListener("click", () => { state.roles.uc += 1; clampRoles(); saveState(); renderSetup(); });
    $("#btn-mw-dec").addEventListener("click", () => { state.roles.mw = Math.max(0, state.roles.mw - 1); clampRoles(); saveState(); renderSetup(); });
    $("#btn-mw-inc").addEventListener("click", () => { state.roles.mw += 1; clampRoles(); saveState(); renderSetup(); });
    $("#toggle-mystery-roles").addEventListener("change", (e) => { state.roles.mystery = e.target.checked; saveState(); });

    // Setup Topic Picker
    $("#setup-type-filters").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-type]");
      if (!btn) return;
      setupTypeFilter = btn.getAttribute("data-type");
      renderSetup();
    });

    $("#setup-topic-grid").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-toggle-cat]");
      if (!btn) return;
      const id = btn.getAttribute("data-toggle-cat");
      toggleSelectedCategory(id);
      playTone("click");
      renderSetup();
    });

    $("#btn-select-all-topics").addEventListener("click", () => {
      if (state.selectedCategoryIds.length === state.categories.length) {
        state.selectedCategoryIds = state.categories.length ? [state.categories[0].id] : [];
      } else {
        state.selectedCategoryIds = state.categories.map((c) => c.id);
      }
      playTone("click");
      saveState();
      renderSetup();
    });

    $("#btn-reset-used-pairs").addEventListener("click", () => {
      const poolIds = new Set(getPairPool().map((p) => p.id));
      state.usedPairIds = state.usedPairIds.filter((id) => !poolIds.has(id));
      saveState();
      renderSetup();
      showToast("Riwayat pasangan untuk topik terpilih sudah direset.");
    });

    // Settings
    $("#toggle-topic-hint").addEventListener("change", (e) => { state.settings.showTopicHint = e.target.checked; saveState(); });
    $("#toggle-mw-not-first").addEventListener("change", (e) => { state.settings.mrWhiteNotFirst = e.target.checked; saveState(); });
    $("#toggle-clue-notes").addEventListener("change", (e) => { state.settings.clueNotes = e.target.checked; saveState(); });
    $("#select-voting-mode").addEventListener("change", (e) => { state.settings.votingMode = e.target.value; saveState(); });
    $("#select-timer-seconds").addEventListener("change", (e) => { state.settings.timerSeconds = Number(e.target.value); saveState(); });

    // Start Game
    $("#btn-start-game").addEventListener("click", startNewGame);

    // Abort / Change Topic mid-game
    $("#btn-abort-game").addEventListener("click", () => {
      if (activeGame && activeGame.phase === "victory") {
        activeGame = null;
        switchView("setup");
        return;
      }
      askConfirm("Keluar dari Ronde?", "Ronde aktif akan dibatalkan dan Anda kembali ke menu pemilihan topik & pemain.", () => {
        stopTimer();
        activeGame = null;
        switchView("setup");
      }, "Ya, Ganti Topik");
    });

    // Delegated Events for Active Game Stage
    const stageRoot = $("#game-stage-root");
    stageRoot.addEventListener("click", handleGameClick);
    stageRoot.addEventListener("input", handleGameInput);
    stageRoot.addEventListener("submit", handleGameSubmit);

    // Topics Manager Events
    $("#btn-new-category").addEventListener("click", () => openCategoryEditor(null));
    $("#input-topic-search").addEventListener("input", (e) => {
      topicsSearch = e.target.value;
      renderTopicsManager();
    });

    $("#topics-type-filters").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-type]");
      if (!btn) return;
      topicsTypeFilter = btn.getAttribute("data-type");
      renderTopicsManager();
    });

    $("#btn-toggle-spoilers").addEventListener("click", () => {
      showSpoilers = !showSpoilers;
      renderTopicsManager();
    });

    $("#btn-reset-all-topics").addEventListener("click", () => {
      askConfirm(
        "Reset Topik Bawaan?",
        "Semua topik bawaan dikembalikan ke isi asli. Topik kustom buatan tim Anda tetap aman.",
        () => {
          const custom = state.categories.filter((c) => !c.builtin);
          state.categories = [...custom, ...deepClone(DEFAULT_CATEGORIES)];
          const validIds = new Set(state.categories.map((c) => c.id));
          state.selectedCategoryIds = state.selectedCategoryIds.filter((id) => validIds.has(id));
          if (!state.selectedCategoryIds.length) state.selectedCategoryIds = [state.categories[0].id];
          saveState();
          renderTopicsManager();
          showToast("Topik bawaan berhasil dikembalikan.");
        },
        "Reset Bawaan"
      );
    });

    $("#category-grid").addEventListener("click", (e) => {
      if (e.target.closest("[data-open-new-cat]")) {
        openCategoryEditor(null);
        return;
      }
      const toggleBtn = e.target.closest("[data-toggle-cat-manager]");
      if (toggleBtn) {
        toggleSelectedCategory(toggleBtn.getAttribute("data-toggle-cat-manager"));
        playTone("click");
        renderTopicsManager();
        return;
      }
      const editBtn = e.target.closest("[data-edit-cat]");
      if (editBtn) {
        openCategoryEditor(editBtn.getAttribute("data-edit-cat"));
      }
    });

    // Export / Import JSON
    $("#btn-export-json").addEventListener("click", exportCustomTopics);
    $("#btn-import-json").addEventListener("click", () => {
      $("#input-import-file").value = "";
      $("#textarea-import-json").value = "";
      openModal("modal-import-json");
    });

    $("#input-import-file").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $("#textarea-import-json").value = String(reader.result || "");
      };
      reader.readAsText(file);
    });

    $("#btn-confirm-import-json").addEventListener("click", () => {
      const txt = $("#textarea-import-json").value.trim();
      if (!txt) {
        showToast("Pilih file atau tempel teks JSON terlebih dahulu.");
        return;
      }
      if (importTopicsFromJsonText(txt)) {
        closeModal("modal-import-json");
      }
    });

    // Category Modal Delegated Events
    $("#modal-category").addEventListener("click", handleCategoryModalClick);
    $("#modal-category").addEventListener("submit", handleCategoryModalSubmit);

    // Scores reset
    $("#btn-reset-scores").addEventListener("click", () => {
      askConfirm(
        "Reset Skor & Riwayat?",
        "Semua poin klasemen dan riwayat ronde akan dihapus permanen.",
        () => {
          state.scores = {};
          state.history = [];
          saveState();
          renderScores();
          showToast("Papan skor dan riwayat berhasil direset.");
        },
        "Reset Semua"
      );
    });

    // Peek secret word modal
    $("#modal-peek-body").addEventListener("click", (e) => {
      const pickBtn = e.target.closest("[data-peek-player]");
      if (!pickBtn || !activeGame) return;
      const p = activeGame.players.find((pl) => pl.id === pickBtn.getAttribute("data-peek-player"));
      if (!p) return;
      renderPeekConfirm(p);
    });

    // Modal close buttons & backdrop click
    document.addEventListener("click", (e) => {
      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        closeModal(closeBtn.getAttribute("data-close-modal"));
        return;
      }
      if (e.target.classList.contains("modal-backdrop")) {
        e.target.classList.remove("is-open");
      }
    });

    $("#btn-confirm-ok").addEventListener("click", () => {
      closeModal("modal-confirm");
      if (typeof confirmCallback === "function") {
        const fn = confirmCallback;
        confirmCallback = null;
        fn();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $$(".modal-backdrop.is-open").forEach((m) => m.classList.remove("is-open"));
      }
    });
  }

  function toggleSelectedCategory(id) {
    const idx = state.selectedCategoryIds.indexOf(id);
    if (idx >= 0) {
      if (state.selectedCategoryIds.length === 1) {
        showToast("Minimal 1 topik harus tetap aktif.");
        return;
      }
      state.selectedCategoryIds.splice(idx, 1);
    } else {
      state.selectedCategoryIds.push(id);
    }
    saveState();
    updateNavBadge();
  }

  function handleGameClick(e) {
    if (!activeGame) return;

    if (e.target.closest("#btn-reveal-card")) {
      activeGame.cardRevealed = true;
      playTone("flip");
      renderGame();
      return;
    }

    if (e.target.closest("#btn-next-reveal")) {
      if (activeGame.revealIndex < activeGame.players.length - 1) {
        activeGame.revealIndex += 1;
        activeGame.cardRevealed = false;
        playTone("click");
        renderGame();
      } else {
        enterDescribePhase(true);
      }
      return;
    }

    if (e.target.closest("#btn-prev-speaker")) {
      activeGame.describeIndex = Math.max(0, activeGame.describeIndex - 1);
      renderGame();
      return;
    }

    if (e.target.closest("#btn-next-speaker")) {
      if (activeGame.describeIndex < activeGame.describeOrder.length - 1) {
        activeGame.describeIndex += 1;
        playTone("click");
        renderGame();
      } else {
        enterDiscussPhase();
      }
      return;
    }

    if (e.target.closest("#btn-skip-to-discuss")) {
      enterDiscussPhase();
      return;
    }

    if (e.target.closest("#btn-timer-toggle")) {
      toggleTimer();
      return;
    }

    if (e.target.closest("#btn-timer-plus30")) {
      activeGame.timer.remaining += 30;
      activeGame.timer.total = Math.max(activeGame.timer.total, activeGame.timer.remaining);
      renderTimerOnly();
      return;
    }

    if (e.target.closest("#btn-timer-reset")) {
      stopTimer();
      activeGame.timer.total = Number(state.settings.timerSeconds) || 90;
      activeGame.timer.remaining = activeGame.timer.total;
      renderTimerOnly();
      return;
    }

    if (e.target.closest("#btn-extra-describe")) {
      enterDescribePhase(false);
      return;
    }

    if (e.target.closest("#btn-go-vote")) {
      enterVotePhase(null);
      return;
    }

    if (e.target.closest("#btn-back-to-discuss")) {
      enterDiscussPhase();
      return;
    }

    if (e.target.closest("#btn-open-peek")) {
      openPeekModal();
      return;
    }

    // Voting mode switches
    if (e.target.closest("#btn-switch-secret-vote")) {
      state.settings.votingMode = "secret";
      saveState();
      enterVotePhase(activeGame.voting.candidates);
      return;
    }

    if (e.target.closest("#btn-switch-quick-vote")) {
      state.settings.votingMode = "quick";
      saveState();
      enterVotePhase(activeGame.voting.candidates);
      return;
    }

    // Quick voting selection
    const selectVoteBtn = e.target.closest("[data-select-vote]");
    if (selectVoteBtn) {
      activeGame.voting.selectedTargetId = selectVoteBtn.getAttribute("data-select-vote");
      playTone("click");
      renderGame();
      return;
    }

    if (e.target.closest("#btn-confirm-eliminate")) {
      const targetId = activeGame.voting.selectedTargetId;
      if (!targetId) return;
      eliminatePlayer(targetId);
      return;
    }

    // Secret voting
    if (e.target.closest("#btn-open-secret-vote")) {
      activeGame.voting.secretRevealed = true;
      playTone("flip");
      renderGame();
      return;
    }

    const castSecretBtn = e.target.closest("[data-cast-secret-vote]");
    if (castSecretBtn) {
      const targetId = castSecretBtn.getAttribute("data-cast-secret-vote");
      activeGame.voting.votes[targetId] = (activeGame.voting.votes[targetId] || 0) + 1;
      activeGame.voting.secretRevealed = false;
      activeGame.voting.secretVoterIndex += 1;
      playTone("click");

      if (activeGame.voting.secretVoterIndex >= activeGame.voting.secretVoters.length) {
        // Tally votes
        let maxVotes = 0;
        for (const count of Object.values(activeGame.voting.votes)) {
          if (count > maxVotes) maxVotes = count;
        }
        const topIds = Object.entries(activeGame.voting.votes)
          .filter(([, count]) => count === maxVotes)
          .map(([id]) => id);

        if (topIds.length === 1) {
          eliminatePlayer(topIds[0]);
        } else {
          activeGame.voting.candidates = topIds;
          activeGame.voting.isTie = true;
          renderGame();
        }
      } else {
        renderGame();
      }
      return;
    }

    if (e.target.closest("#btn-revote-tie")) {
      enterVotePhase(activeGame.voting.candidates);
      return;
    }

    // Mr White confirmation buttons
    if (e.target.closest("#btn-mw-accept")) {
      const mw = activeGame.players.find((p) => p.id === activeGame.eliminatedPlayerId);
      finalizeVictory({
        type: "mrwhite",
        title: "Mr. White Menang!",
        subtitle: `${mw ? mw.name : "Mr. White"} berhasil menebak kata rahasia Warga!`
      }, true);
      return;
    }

    if (e.target.closest("#btn-mw-reject")) {
      const win = checkVictoryCondition();
      if (win) finalizeVictory(win);
      else {
        activeGame.phase = "eliminated";
        renderGame();
      }
      return;
    }

    if (e.target.closest("#btn-next-cycle")) {
      enterDescribePhase(false);
      return;
    }

    if (e.target.closest("#btn-play-again")) {
      startNewGame();
      return;
    }

    if (e.target.closest("#btn-change-topic-after")) {
      activeGame = null;
      switchView("setup");
      return;
    }

    if (e.target.closest("#btn-view-scores-after")) {
      activeGame = null;
      switchView("scores");
    }
  }

  function handleGameInput(e) {
    const clueInput = e.target.closest("[data-clue-input]");
    if (clueInput && activeGame) {
      const pid = clueInput.getAttribute("data-clue-input");
      const p = activeGame.players.find((pl) => pl.id === pid);
      if (p) p.clue = clueInput.value;
    }
  }

  function handleGameSubmit(e) {
    if (e.target.id === "form-mw-guess" && activeGame) {
      e.preventDefault();
      const input = $("#input-mw-guess");
      const guess = input.value.trim();
      if (!guess) return;

      const normGuess = normalizeText(guess);
      const normTarget = normalizeText(activeGame.civilianWord);
      if (normGuess === normTarget) {
        const mw = activeGame.players.find((p) => p.id === activeGame.eliminatedPlayerId);
        finalizeVictory({
          type: "mrwhite",
          title: "Mr. White Menang!",
          subtitle: `${mw ? mw.name : "Mr. White"} menebak tepat: "${activeGame.civilianWord}"!`
        }, true);
        return;
      }

      activeGame.mrWhiteGuess = guess;
      const partial = normGuess.length >= 3 && (normTarget.includes(normGuess) || normGuess.includes(normTarget));
      activeGame.mrWhiteHint = partial
        ? "Tebakan ini sangat dekat! Silakan putuskan bersama tim apakah dianggap benar."
        : "Tidak persis sama dengan kata Warga. Jika ini sinonim atau salah ketik tipis, tim bisa tetap menganggapnya benar.";
      renderGame();
    }
  }

  function openPeekModal() {
    if (!activeGame) return;
    const alive = activeGame.players.filter((p) => p.alive);
    $("#modal-peek-body").innerHTML = `
      <p class="text-sm text-muted mb-2">Pilih namamu untuk mengecek ulang kata rahasia. Pastikan pemain lain tidak melihat layar.</p>
      <div class="stack-sm">
        ${alive.map((p) => `
          <button type="button" class="btn btn-secondary btn-block" style="justify-content:flex-start;" data-peek-player="${escapeHtml(p.id)}">
            <span class="avatar" style="background:${p.color}">${escapeHtml(getInitials(p.name))}</span>
            <span>${escapeHtml(p.name)}</span>
          </button>
        `).join("")}
      </div>
    `;
    openModal("modal-peek-word");
  }

  function renderPeekConfirm(p) {
    const isMw = p.role === "mrwhite";
    $("#modal-peek-body").innerHTML = `
      <div class="secret-envelope is-revealed ${isMw ? "is-mrwhite" : ""}" style="margin:0;">
        <span class="text-xs font-bold text-muted" style="text-transform:uppercase;">Kartu ${escapeHtml(p.name)}</span>
        ${isMw ? `
          <span class="tag tag-role-mrwhite">MR. WHITE</span>
          <div class="secret-word" style="font-size:1.45rem;">Tidak Ada Kata</div>
        ` : `
          <div class="secret-word ${activeGame.category.type === "kalimat" ? "is-sentence" : ""}" style="font-size:1.5rem;">${escapeHtml(p.word)}</div>
        `}
      </div>
    `;
  }

  function handleCategoryModalClick(e) {
    const emojiBtn = e.target.closest("[data-pick-emoji]");
    if (emojiBtn) {
      editorTempEmoji = emojiBtn.getAttribute("data-pick-emoji");
      $$("#editor-emoji-grid .emoji-btn").forEach((b) => {
        b.classList.toggle("is-active", b.getAttribute("data-pick-emoji") === editorTempEmoji);
      });
      return;
    }

    if (e.target.closest("#btn-save-new-cat")) {
      const name = $("#new-cat-name").value.trim();
      if (!name) {
        showToast("Nama topik wajib diisi.");
        return;
      }
      const type = $("#new-cat-type").value;
      const desc = $("#new-cat-desc").value.trim();
      const bulkPairs = parseBulkPairs($("#new-cat-bulk").value);
      const newCat = {
        id: uid("cat"),
        name,
        emoji: editorTempEmoji,
        type,
        description: desc || "Topik kustom buatan tim.",
        builtin: false,
        pairs: bulkPairs
      };
      state.categories.unshift(newCat);
      state.selectedCategoryIds.push(newCat.id);
      saveState();
      playTone("click");
      renderTopicsManager();
      renderSetup();
      showToast(`Topik "${name}" berhasil dibuat!`);
      openCategoryEditor(newCat.id);
      return;
    }

    const cat = state.categories.find((c) => c.id === editorCategoryId);
    if (!cat) return;

    if (e.target.closest("#btn-update-cat-meta")) {
      const name = $("#edit-cat-name").value.trim();
      if (!name) {
        showToast("Nama topik tidak boleh kosong.");
        return;
      }
      cat.name = name;
      cat.type = $("#edit-cat-type").value;
      cat.description = $("#edit-cat-desc").value.trim();
      cat.emoji = editorTempEmoji;
      $("#modal-cat-title").textContent = `${cat.emoji} ${cat.name}`;
      saveState();
      renderTopicsManager();
      renderSetup();
      showToast("Info topik berhasil diperbarui.");
      return;
    }

    if (e.target.closest("#btn-add-bulk-pairs")) {
      const raw = $("#input-bulk-pairs").value;
      const addedPairs = parseBulkPairs(raw);
      if (!addedPairs.length) {
        showToast("Tidak ada baris valid. Gunakan format: Kata A | Kata B");
        return;
      }
      cat.pairs.unshift(...addedPairs);
      editorShowPairs = true;
      saveState();
      renderExistingCategoryModalBody(cat);
      renderTopicsManager();
      renderSetup();
      showToast(`${addedPairs.length} pasangan berhasil ditambahkan!`);
      return;
    }

    const delPairBtn = e.target.closest("[data-delete-pair]");
    if (delPairBtn) {
      const pid = delPairBtn.getAttribute("data-delete-pair");
      cat.pairs = cat.pairs.filter((p) => p.id !== pid);
      saveState();
      renderExistingCategoryModalBody(cat);
      renderTopicsManager();
      renderSetup();
      return;
    }

    if (e.target.closest("#btn-editor-toggle-blur")) {
      editorShowPairs = !editorShowPairs;
      renderExistingCategoryModalBody(cat);
      return;
    }

    if (e.target.closest("#btn-cat-reset-used")) {
      const ids = new Set((cat.pairs || []).map((p) => p.id));
      state.usedPairIds = state.usedPairIds.filter((id) => !ids.has(id));
      saveState();
      renderTopicsManager();
      renderSetup();
      showToast(`Riwayat main untuk "${cat.name}" direset.`);
      return;
    }

    if (e.target.closest("#btn-delete-cat")) {
      askConfirm(
        `Hapus "${cat.name}"?`,
        "Topik kustom beserta semua pasangan kata di dalamnya akan dihapus.",
        () => {
          state.categories = state.categories.filter((c) => c.id !== cat.id);
          state.selectedCategoryIds = state.selectedCategoryIds.filter((id) => id !== cat.id);
          if (!state.selectedCategoryIds.length && state.categories.length) {
            state.selectedCategoryIds = [state.categories[0].id];
          }
          saveState();
          closeModal("modal-category");
          renderTopicsManager();
          renderSetup();
          showToast("Topik kustom berhasil dihapus.");
        },
        "Hapus Topik"
      );
      return;
    }

    if (e.target.closest("#btn-restore-builtin-cat")) {
      const orig = DEFAULT_CATEGORIES.find((c) => c.id === cat.id);
      if (!orig) return;
      cat.pairs = deepClone(orig.pairs);
      saveState();
      renderExistingCategoryModalBody(cat);
      renderTopicsManager();
      renderSetup();
      showToast("Isi topik dikembalikan ke bawaan.");
    }
  }

  function handleCategoryModalSubmit(e) {
    if (e.target.id === "form-add-pair") {
      e.preventDefault();
      const cat = state.categories.find((c) => c.id === editorCategoryId);
      if (!cat) return;
      const a = $("#input-pair-a").value.trim();
      const b = $("#input-pair-b").value.trim();
      if (!a || !b) return;
      if (normalizeText(a) === normalizeText(b)) {
        showToast("Kedua kata/kalimat harus berbeda.");
        return;
      }
      cat.pairs.unshift({ id: uid("pair"), a, b });
      editorShowPairs = true;
      saveState();
      renderExistingCategoryModalBody(cat);
      renderTopicsManager();
      renderSetup();
      showToast("Pasangan baru ditambahkan.");
      setTimeout(() => {
        const inp = document.getElementById("input-pair-a");
        if (inp) inp.focus();
      }, 30);
    }
  }

  /* ---------- Init ---------- */
  applyThemeAndSound();
  bindEvents();
  renderSetup();
})();
