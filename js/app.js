/* ============================================================================
   Course Platform + Password-Protected Edit Mode + GitHub/Vercel Publisher
   ============================================================================ */

const STORAGE_KEYS = {
  DRAFT: "course_platform_draft_v1",
  WATCHED: "java_course_watched_v2",
  GH_CFG: "course_platform_gh_cfg_v1",
  EDIT_SESSION: "course_platform_edit_session_v1"
};

// Fallback data used only if fetch("data/courses.json") fails (e.g., opened via file://)
const FALLBACK_DATA = {
  siteTitle: "منصة شرح المواد الدراسية",
  siteSubtitle: "فيديوهات شرح، ملخصات، وملفات المواد في مكان واحد",
  adminPasswordHash: "ac9689e2272427085e35b9d3e3e8bed88cb3434828b43b86fc0596cad4c6e270",
  subjects: [
    {
      id: "java-fundamentals",
      name: "Java Programming Fundamentals",
      subtitle: "منهج البرمجة بالكامل (Ch 1–7 + Labs 00 & 01)",
      icon: "{J}",
      color: "#38bdf8",
      examUrl: "mock_exam.html",
      examLabel: "📝 افتح محاكي الامتحان (ساعتين)",
      episodes: [
        {
          id: "java-ep-1",
          num: 1,
          title: "Episode 1: Intro to Computers & Java",
          sub: "Chapter 1 + Lab 00 — Hardware, JVM/JRE/JDK, HelloWorld, Escape Sequences & 3 Error Types",
          durEn: "2.5 min",
          durAr: "6.8 min",
          enSrc: "videos/en/Episode_01_Intro_To_Java_And_Lab00_EN_ARSub.mp4",
          arSrc: "videos/ar/Episode_01_Intro_To_Java_And_Lab00.mp4",
          topics: ["CPU & RAM (Volatile)", "Compiler (javac) vs JVM", "JDK / JRE / JVM", "print vs println", "Escape Sequences (\\n \\t \\\\)", "Syntax / Runtime / Logic Errors"],
          tip: "تريكة امتحان: الكومبايلر javac بيحوّل .java لـ .class (Bytecode). وقسمة 9 / 5 بتدي 1 (Logic Error)، أما 1 / 0 فـ Runtime Error!"
        }
      ],
      files: []
    }
  ]
};

let liveData = null;
let siteData = null;
let currentSubjectId = null;
let currentEpIdx = 0;
let track = "en";
let isEditMode = false;
let hasUnsavedChanges = false;
let watched = JSON.parse(localStorage.getItem(STORAGE_KEYS.WATCHED) || "{}");

// Pending local file uploads queued for GitHub push: { [repoPath]: { base64, blobUrl, name, size } }
const pendingUploads = {};

/* ---------- Pure JS SHA-256 (works on HTTPS, localhost, AND file://) ---------- */
async function sha256Hex(message) {
  if (window.crypto && window.crypto.subtle) {
    try {
      const data = new TextEncoder().encode(message);
      const hashBuffer = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
    } catch (_) { /* fallback below */ }
  }
  return sha256Fallback(message);
}

function sha256Fallback(ascii) {
  function rightRotate(v, amt) { return (v >>> amt) | (v << (32 - amt)); }
  const mathPow = Math.pow, maxWord = mathPow(2, 32);
  let result = "", words = [], asciiBitLength = ascii.length * 8;
  const hash = sha256Fallback.h = sha256Fallback.h || [];
  const k = sha256Fallback.k = sha256Fallback.k || [];
  let primeCounter = k.length, isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  ascii += "\x80";
  while ((ascii.length % 64) - 56) ascii += "\x00";
  for (let i = 0; i < ascii.length; i++) {
    const j = ascii.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;
  const H = hash.slice(0, 8);
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, j += 16), oldHash = H.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15], w2 = w[i - 2];
      const a = H[0], e = H[4];
      const temp1 = H[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & H[5]) ^ (~e & H[6])) + k[i] + (w[i] = (i < 16) ? w[i] : (
          w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
          w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
      H.unshift((temp1 + temp2) | 0);
      H[4] = (H[4] + temp1) | 0;
      H.pop();
    }
    for (let i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (H[i] >> (j * 8)) & 255;
      result += ((b < 16) ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

/* ---------- Utilities ---------- */
function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 3200);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function slugify(str) {
  return String(str || "item")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/^-+|-+$/g, "") || ("sub-" + Date.now());
}

function sanitizeFileName(name) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function getCurrentSubject() {
  return siteData.subjects.find(s => s.id === currentSubjectId) || siteData.subjects[0];
}

function saveDraft() {
  hasUnsavedChanges = true;
  localStorage.setItem(STORAGE_KEYS.DRAFT, JSON.stringify(siteData));
  updateAdminBadges();
}

function updateAdminBadges() {
  const unsavedEl = document.getElementById("unsaved-badge");
  unsavedEl.classList.toggle("show", hasUnsavedChanges);
  const uploadCount = Object.keys(pendingUploads).length;
  const upEl = document.getElementById("pending-uploads-badge");
  if (uploadCount > 0) {
    upEl.textContent = `📤 ${uploadCount} ملف جاهز للرفع`;
    upEl.classList.add("show");
  } else {
    upEl.classList.remove("show");
  }
}

/* ---------- Video Source Resolver (MP4 / YouTube / Google Drive / Pending Blob) ---------- */
function resolveMediaUrl(rawUrl) {
  if (!rawUrl) return { type: "none", url: "" };
  const trimmed = rawUrl.trim();

  // If this path was just uploaded locally in Edit Mode, preview using its Blob URL
  if (pendingUploads[trimmed]) {
    return { type: "video", url: pendingUploads[trimmed].blobUrl };
  }

  // YouTube
  const ytMatch = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch) {
    return { type: "iframe", url: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0` };
  }

  // Google Drive
  const gdMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (gdMatch) {
    return { type: "iframe", url: `https://drive.google.com/file/d/${gdMatch[1]}/preview` };
  }

  // Vimeo
  const vmMatch = trimmed.match(/vimeo\.com\/(\d+)/);
  if (vmMatch) {
    return { type: "iframe", url: `https://player.vimeo.com/video/${vmMatch[1]}` };
  }

  return { type: "video", url: trimmed };
}

/* ---------- Initialization ---------- */
async function init() {
  try {
    const res = await fetch(`data/courses.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load courses.json");
    liveData = await res.json();
  } catch (err) {
    console.warn("Using fallback course data:", err.message);
    liveData = JSON.parse(JSON.stringify(FALLBACK_DATA));
  }

  // Restore draft if admin has unpublished edits in localStorage
  const savedDraft = localStorage.getItem(STORAGE_KEYS.DRAFT);
  if (savedDraft) {
    try {
      siteData = JSON.parse(savedDraft);
      hasUnsavedChanges = true;
    } catch (_) {
      siteData = JSON.parse(JSON.stringify(liveData));
    }
  } else {
    siteData = JSON.parse(JSON.stringify(liveData));
  }

  if (sessionStorage.getItem(STORAGE_KEYS.EDIT_SESSION) === "1") {
    enableEditModeUI();
  }

  currentSubjectId = siteData.subjects[0]?.id || null;
  renderAll();
}

/* ---------- Rendering ---------- */
function renderAll() {
  renderSubjectsBar();
  renderCurrentSubject();
  updateAdminBadges();
}

function renderSubjectsBar() {
  const bar = document.getElementById("subjects-bar");
  bar.innerHTML = "";
  siteData.subjects.forEach(sub => {
    const btn = document.createElement("button");
    btn.className = `subject-tab ${sub.id === currentSubjectId ? "active" : ""}`;
    btn.onclick = () => selectSubject(sub.id);
    const epCount = (sub.episodes || []).length;
    const fileCount = (sub.files || []).length;
    btn.innerHTML = `
      <span class="sub-icon" style="background:${escapeHtml(sub.color || "#38bdf8")}">${escapeHtml(sub.icon || "📚")}</span>
      <span>${escapeHtml(sub.name)}</span>
      <span class="sub-count">(${epCount} فيديو • ${fileCount} ملف)</span>
    `;
    bar.appendChild(btn);
  });

  if (isEditMode) {
    const addBtn = document.createElement("button");
    addBtn.className = "subject-tab";
    addBtn.style.borderStyle = "dashed";
    addBtn.style.color = "var(--accent)";
    addBtn.onclick = () => openSubjectModal();
    addBtn.innerHTML = `+ إضافة مادة جديدة`;
    bar.appendChild(addBtn);
  }
}

function selectSubject(subId) {
  currentSubjectId = subId;
  currentEpIdx = 0;
  renderAll();
}

function renderCurrentSubject() {
  const sub = getCurrentSubject();
  if (!sub) return;

  // Header branding for active subject
  const brandIcon = document.getElementById("brand-icon");
  brandIcon.textContent = sub.icon || "📚";
  brandIcon.style.background = `linear-gradient(135deg, ${sub.color || "#38bdf8"}, var(--accent2))`;
  document.getElementById("brand-title").textContent = sub.name;
  document.getElementById("brand-sub").textContent = sub.subtitle || siteData.siteSubtitle || "";
  document.title = `${sub.name} — ${siteData.siteTitle || "منصة الشرح"}`;

  // Exam button
  const examBtn = document.getElementById("exam-link-btn");
  if (sub.examUrl) {
    examBtn.style.display = "inline-flex";
    examBtn.href = sub.examUrl;
    examBtn.textContent = sub.examLabel || "📝 افتح محاكي الامتحان";
  } else {
    examBtn.style.display = "none";
  }

  const episodes = sub.episodes || [];
  if (currentEpIdx >= episodes.length) currentEpIdx = Math.max(0, episodes.length - 1);

  renderPlaylist();
  renderFiles();
  loadEpisode(currentEpIdx, false);
}

function renderPlaylist() {
  const sub = getCurrentSubject();
  const episodes = sub?.episodes || [];
  const epListEl = document.getElementById("ep-list");

  const wCount = episodes.filter(ep => watched[ep.id]).length;
  document.getElementById("sb-title").textContent = `قائمة الحلقات (${episodes.length})`;
  document.getElementById("prog-text").textContent = `${wCount} / ${episodes.length}`;
  document.getElementById("prog-fill").style.width = episodes.length
    ? `${Math.round((wCount / episodes.length) * 100)}%`
    : "0%";

  if (episodes.length === 0) {
    epListEl.innerHTML = `<div class="empty-files">لا توجد فيديوهات في هذه المادة بعد.${isEditMode ? "<br/>اضغط <b>+ فيديو</b> لإضافة أول شرح." : ""}</div>`;
    return;
  }

  epListEl.innerHTML = "";
  episodes.forEach((ep, i) => {
    const isWatched = !!watched[ep.id];
    const div = document.createElement("div");
    div.className = `ep-item ${i === currentEpIdx ? "active" : ""} ${isWatched ? "watched" : ""}`;
    div.onclick = () => loadEpisode(i, true);
    const dur = (track === "ar" && ep.arSrc) ? (ep.durAr || ep.durEn || "") : (ep.durEn || ep.durAr || "");
    div.innerHTML = `
      <div class="ep-num">${isWatched ? "✓" : (ep.num || i + 1)}</div>
      <div class="ep-info">
        <h3>${escapeHtml(ep.title)}</h3>
        <div class="meta">
          <span>حلقة ${ep.num || i + 1}</span>
          <span>${dur ? "⏱ " + escapeHtml(dur) : ""}</span>
        </div>
      </div>
      <div class="ep-btns">
        <button class="icon-btn check-btn" title="تحديد كمشاهد" onclick="toggleWatchedById('${escapeHtml(ep.id)}', event)">${isWatched ? "✓" : ""}</button>
        <button class="icon-btn edit-only" title="تعديل الفيديو" onclick="openEpisodeModal(${i}, event)">✏️</button>
        <button class="icon-btn del edit-only" title="حذف الفيديو" onclick="deleteEpisode(${i}, event)">🗑️</button>
      </div>
    `;
    epListEl.appendChild(div);
  });
}

function loadEpisode(idx, autoplay) {
  const sub = getCurrentSubject();
  const episodes = sub?.episodes || [];
  const wrap = document.getElementById("video-wrap");
  const meta = document.getElementById("player-meta");
  const notesCard = document.getElementById("notes-card");
  const langToggle = document.getElementById("lang-toggle");

  if (!episodes.length) {
    langToggle.style.display = "none";
    meta.style.display = "none";
    notesCard.style.display = "none";
    wrap.innerHTML = `
      <div class="empty-player">
        <div class="big-ico">🎬</div>
        <h3>لا توجد فيديوهات في "${escapeHtml(sub.name)}" حتى الآن</h3>
        <p>${isEditMode ? "اضغط على <b>+ فيديو شرح</b> من الشريط العلوي لإضافة أول فيديو." : "تصفح ملفات المادة بالأسفل أو اختر مادة أخرى."}</p>
      </div>
    `;
    return;
  }

  currentEpIdx = idx;
  const ep = episodes[idx];
  meta.style.display = "flex";

  // Show language toggle only if episode has both enSrc & arSrc
  const hasDualTrack = !!(ep.enSrc && ep.arSrc);
  langToggle.style.display = hasDualTrack ? "inline-flex" : "none";
  const rawSrc = (hasDualTrack && track === "ar") ? ep.arSrc : (ep.enSrc || ep.arSrc);
  const media = resolveMediaUrl(rawSrc);

  const speedGroup = document.getElementById("speed-group");
  if (media.type === "iframe") {
    speedGroup.style.display = "none";
    wrap.innerHTML = `<iframe src="${escapeHtml(media.url)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  } else if (media.type === "video") {
    speedGroup.style.display = "flex";
    wrap.innerHTML = `<video id="video-player" controls preload="metadata"></video>`;
    const video = document.getElementById("video-player");
    video.src = media.url;
    video.load();
    if (autoplay) video.play().catch(() => {});
    video.addEventListener("ended", () => {
      watched[ep.id] = true;
      localStorage.setItem(STORAGE_KEYS.WATCHED, JSON.stringify(watched));
      renderPlaylist();
      updateWatchedBtn();
    });
  } else {
    speedGroup.style.display = "none";
    wrap.innerHTML = `<div class="empty-player"><div class="big-ico">⚠️</div><h3>لم يتم تحديد رابط لهذا الفيديو</h3></div>`;
  }

  const trackLabel = hasDualTrack ? (track === "en" ? " • English + ترجمة عربي" : " • شرح مصري") : "";
  document.getElementById("cur-badge").textContent = `الحلقة ${ep.num || idx + 1} من ${episodes.length}${trackLabel}`;
  document.getElementById("cur-title").textContent = ep.title;
  document.getElementById("cur-sub").textContent = ep.sub || "";

  const topics = ep.topics || [];
  const tip = ep.tip || "";
  if (topics.length || tip) {
    notesCard.style.display = "block";
    document.getElementById("cur-topics").innerHTML = topics.map(t => `<span class="t-tag">${escapeHtml(t)}</span>`).join("");
    const tipEl = document.getElementById("cur-tip");
    tipEl.style.display = tip ? "block" : "none";
    tipEl.textContent = tip;
  } else {
    notesCard.style.display = "none";
  }

  document.getElementById("prev-ep-btn").disabled = idx === 0;
  document.getElementById("next-ep-btn").disabled = idx === episodes.length - 1;
  updateWatchedBtn();
  renderPlaylist();
}

function renderFiles() {
  const sub = getCurrentSubject();
  const files = sub?.files || [];
  const grid = document.getElementById("files-grid");

  if (!files.length) {
    grid.innerHTML = `<div class="empty-files" style="grid-column:1/-1;">لا توجد ملفات مرفقة لهذه المادة حالياً.${isEditMode ? " اضغط <b>+ إضافة ملف</b> لرفع PDF أو مذكرات." : ""}</div>`;
    return;
  }

  const icons = { pdf: "📕", ppt: "📊", doc: "📘", code: "💻", zip: "🗜️", link: "🔗", other: "📄" };
  grid.innerHTML = "";
  files.forEach((f, i) => {
    const href = pendingUploads[f.url] ? pendingUploads[f.url].blobUrl : f.url;
    const card = document.createElement("div");
    card.className = "file-card";
    card.innerHTML = `
      <div class="file-top">
        <div class="file-ico">${icons[f.type] || "📄"}</div>
        <div class="file-info">
          <h4>${escapeHtml(f.title)}</h4>
          <p>${escapeHtml(f.description || (f.type || "file").toUpperCase())}${f.size ? " • " + escapeHtml(f.size) : ""}</p>
        </div>
      </div>
      <div class="file-actions">
        <a href="${escapeHtml(href)}" target="_blank" rel="noopener" class="pill-btn sm primary">فتح / تحميل</a>
        <button class="pill-btn sm edit-only" onclick="openFileModal(${i})">✏️</button>
        <button class="pill-btn sm danger edit-only" onclick="deleteStudyFile(${i})">🗑️</button>
      </div>
    `;
    grid.appendChild(card);
  });
}

/* ---------- Player Controls ---------- */
function setTrack(t) {
  track = t;
  document.getElementById("btn-en").classList.toggle("active", t === "en");
  document.getElementById("btn-ar").classList.toggle("active", t === "ar");
  loadEpisode(currentEpIdx, false);
}

function setSpeed(spd, btn) {
  const video = document.getElementById("video-player");
  if (video) video.playbackRate = spd;
  document.querySelectorAll(".speed-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
}

function goEp(idx) {
  const sub = getCurrentSubject();
  if (idx >= 0 && idx < (sub?.episodes?.length || 0)) loadEpisode(idx, true);
}

function toggleWatchedById(epId, ev) {
  if (ev) ev.stopPropagation();
  watched[epId] = !watched[epId];
  localStorage.setItem(STORAGE_KEYS.WATCHED, JSON.stringify(watched));
  renderPlaylist();
  updateWatchedBtn();
}

function toggleWatchedCurrent() {
  const ep = getCurrentSubject()?.episodes?.[currentEpIdx];
  if (ep) toggleWatchedById(ep.id);
}

function updateWatchedBtn() {
  const ep = getCurrentSubject()?.episodes?.[currentEpIdx];
  const btn = document.getElementById("mark-watched-btn");
  if (!ep) return;
  if (watched[ep.id]) {
    btn.textContent = "✓ تمت المشاهدة";
    btn.style.borderColor = "var(--success)";
    btn.style.color = "var(--success)";
  } else {
    btn.textContent = "○ علّم كـ تمت المشاهدة";
    btn.style.borderColor = "var(--border)";
    btn.style.color = "var(--text)";
  }
}

/* ---------- Modals & Edit Mode Authentication ---------- */
function openModal(id) { document.getElementById(id).classList.add("open"); }
function closeModal(id) { document.getElementById(id).classList.remove("open"); }

function openPasswordModal() {
  if (isEditMode) {
    exitEditMode();
    return;
  }
  document.getElementById("admin-pass-input").value = "";
  document.getElementById("pass-error").classList.remove("show");
  openModal("modal-password");
  setTimeout(() => document.getElementById("admin-pass-input").focus(), 50);
}

async function submitPassword(ev) {
  ev.preventDefault();
  const input = document.getElementById("admin-pass-input").value;
  const hash = await sha256Hex(input);
  const expected = siteData.adminPasswordHash || FALLBACK_DATA.adminPasswordHash;
  if (hash === expected) {
    closeModal("modal-password");
    sessionStorage.setItem(STORAGE_KEYS.EDIT_SESSION, "1");
    enableEditModeUI();
    renderAll();
    showToast("✅ تم تفعيل وضع التعديل بنجاح");
  } else {
    document.getElementById("pass-error").classList.add("show");
  }
}

function enableEditModeUI() {
  isEditMode = true;
  document.body.classList.add("edit-mode");
  const btn = document.getElementById("edit-mode-btn");
  btn.textContent = "🔓 وضع التعديل شغال";
  btn.classList.add("warn");
}

function exitEditMode() {
  isEditMode = false;
  sessionStorage.removeItem(STORAGE_KEYS.EDIT_SESSION);
  document.body.classList.remove("edit-mode");
  const btn = document.getElementById("edit-mode-btn");
  btn.textContent = "🔒 وضع التعديل";
  btn.classList.remove("warn");
  renderAll();
  showToast("🔒 تم قفل وضع التعديل");
}

function openChangePasswordModal() {
  document.getElementById("new-pass-1").value = "";
  document.getElementById("new-pass-2").value = "";
  document.getElementById("change-pass-err").classList.remove("show");
  openModal("modal-change-pass");
}

async function saveNewPassword(ev) {
  ev.preventDefault();
  const p1 = document.getElementById("new-pass-1").value;
  const p2 = document.getElementById("new-pass-2").value;
  const errEl = document.getElementById("change-pass-err");
  if (p1 !== p2) {
    errEl.textContent = "❌ كلمتا السر غير متطابقتين.";
    errEl.classList.add("show");
    return;
  }
  siteData.adminPasswordHash = await sha256Hex(p1);
  saveDraft();
  closeModal("modal-change-pass");
  showToast("🔑 تم تحديث كلمة السر! لا تنسَ النشر على GitHub.");
}

/* ---------- Subject CRUD ---------- */
function openSubjectModal(editId) {
  const isEdit = !!editId;
  document.getElementById("modal-subject-title").textContent = isEdit ? "✏️ تعديل المادة" : "+ إضافة مادة جديدة";
  document.getElementById("sub-edit-id").value = editId || "";
  document.getElementById("delete-subject-btn").style.display = (isEdit && siteData.subjects.length > 1) ? "inline-flex" : "none";

  if (isEdit) {
    const sub = siteData.subjects.find(s => s.id === editId);
    document.getElementById("sub-name").value = sub.name || "";
    document.getElementById("sub-subtitle").value = sub.subtitle || "";
    document.getElementById("sub-icon").value = sub.icon || "📚";
    document.getElementById("sub-color").value = sub.color || "#38bdf8";
    document.getElementById("sub-exam-url").value = sub.examUrl || "";
    document.getElementById("sub-exam-label").value = sub.examLabel || "";
  } else {
    document.getElementById("sub-name").value = "";
    document.getElementById("sub-subtitle").value = "";
    document.getElementById("sub-icon").value = "📚";
    document.getElementById("sub-color").value = "#38bdf8";
    document.getElementById("sub-exam-url").value = "";
    document.getElementById("sub-exam-label").value = "";
  }
  openModal("modal-subject");
}

function saveSubject(ev) {
  ev.preventDefault();
  const editId = document.getElementById("sub-edit-id").value;
  const name = document.getElementById("sub-name").value.trim();
  const subtitle = document.getElementById("sub-subtitle").value.trim();
  const icon = document.getElementById("sub-icon").value.trim() || "📚";
  const color = document.getElementById("sub-color").value || "#38bdf8";
  const examUrl = document.getElementById("sub-exam-url").value.trim();
  const examLabel = document.getElementById("sub-exam-label").value.trim();

  if (editId) {
    const sub = siteData.subjects.find(s => s.id === editId);
    Object.assign(sub, { name, subtitle, icon, color, examUrl, examLabel });
    showToast("✅ تم تعديل بيانات المادة");
  } else {
    const newId = slugify(name) + "-" + Math.floor(Math.random() * 1000);
    siteData.subjects.push({
      id: newId, name, subtitle, icon, color, examUrl, examLabel,
      episodes: [], files: []
    });
    currentSubjectId = newId;
    currentEpIdx = 0;
    showToast("✅ تم إضافة المادة الجديدة");
  }
  saveDraft();
  closeModal("modal-subject");
  renderAll();
}

function deleteCurrentSubject() {
  if (siteData.subjects.length <= 1) return;
  const sub = getCurrentSubject();
  if (!confirm(`هل أنت متأكد من حذف مادة "${sub.name}" بكل فيديوهاتها وملفاتها؟`)) return;
  siteData.subjects = siteData.subjects.filter(s => s.id !== sub.id);
  currentSubjectId = siteData.subjects[0].id;
  currentEpIdx = 0;
  saveDraft();
  closeModal("modal-subject");
  renderAll();
  showToast("🗑️ تم حذف المادة");
}

/* ---------- Episode / Video CRUD ---------- */
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      resolve(result.split(",")[1] || "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleVideoFilePick(input) {
  const file = input.files?.[0];
  if (!file) return;
  const mb = file.size / (1024 * 1024);
  const statusEl = document.getElementById("ep-upload-status");
  if (mb > 5) {
    statusEl.innerHTML = `<span style="color:var(--warn);">⚠️ حجم الفيديو ${mb.toFixed(1)} MB كبير على الرفع المباشر من المتصفح (ممكن يفصل مع النت البطيء). الأفضل ترفعه على YouTube (Unlisted) أو Google Drive وتحط الرابط تحت — أو ترفعه بالـ git push!</span>`;
    input.value = "";
    return;
  }
  statusEl.textContent = "⏳ جاري تجهيز الفيديو...";
  const base64 = await readFileAsBase64(file);
  const sub = getCurrentSubject();
  const repoPath = `videos/${slugify(sub.id)}/${Date.now()}_${sanitizeFileName(file.name)}`;
  pendingUploads[repoPath] = {
    base64,
    blobUrl: URL.createObjectURL(file),
    name: file.name,
    size: `${mb.toFixed(1)} MB`
  };
  document.getElementById("ep-src-main").value = repoPath;
  if (!document.getElementById("ep-title").value) {
    document.getElementById("ep-title").value = file.name.replace(/\.[^.]+$/, "");
  }
  statusEl.innerHTML = `<span style="color:var(--success);">✅ جاهز للرفع: ${escapeHtml(file.name)} (${mb.toFixed(1)} MB)</span>`;
  updateAdminBadges();
}

function openEpisodeModal(editIdx, ev) {
  if (ev) ev.stopPropagation();
  const isEdit = typeof editIdx === "number";
  document.getElementById("modal-ep-title").textContent = isEdit ? "✏️ تعديل الفيديو" : "+ إضافة فيديو شرح";
  document.getElementById("ep-edit-idx").value = isEdit ? String(editIdx) : "";
  document.getElementById("ep-file-upload").value = "";
  document.getElementById("ep-upload-status").textContent = "مناسب للفيديوهات حتى 25 ميجا. للفيديوهات الأكبر استخدم رابط YouTube (Unlisted) أو Google Drive بالأسفل.";

  if (isEdit) {
    const ep = getCurrentSubject().episodes[editIdx];
    document.getElementById("ep-title").value = ep.title || "";
    document.getElementById("ep-sub").value = ep.sub || "";
    document.getElementById("ep-src-main").value = ep.enSrc || ep.arSrc || "";
    document.getElementById("ep-src-ar").value = (ep.enSrc && ep.arSrc) ? ep.arSrc : "";
    document.getElementById("ep-dur-main").value = ep.durEn || ep.durAr || "";
    document.getElementById("ep-topics").value = (ep.topics || []).join(", ");
    document.getElementById("ep-tip").value = ep.tip || "";
  } else {
    document.getElementById("ep-title").value = "";
    document.getElementById("ep-sub").value = "";
    document.getElementById("ep-src-main").value = "";
    document.getElementById("ep-src-ar").value = "";
    document.getElementById("ep-dur-main").value = "";
    document.getElementById("ep-topics").value = "";
    document.getElementById("ep-tip").value = "";
  }
  openModal("modal-episode");
}

function saveEpisode(ev) {
  ev.preventDefault();
  const sub = getCurrentSubject();
  const editIdxRaw = document.getElementById("ep-edit-idx").value;
  const title = document.getElementById("ep-title").value.trim();
  const subText = document.getElementById("ep-sub").value.trim();
  const enSrc = document.getElementById("ep-src-main").value.trim();
  const arSrc = document.getElementById("ep-src-ar").value.trim();
  const durEn = document.getElementById("ep-dur-main").value.trim();
  const topics = document.getElementById("ep-topics").value.split(",").map(s => s.trim()).filter(Boolean);
  const tip = document.getElementById("ep-tip").value.trim();

  if (editIdxRaw !== "") {
    const idx = Number(editIdxRaw);
    const ep = sub.episodes[idx];
    Object.assign(ep, { title, sub: subText, enSrc, arSrc, durEn, durAr: ep.durAr || durEn, topics, tip });
    currentEpIdx = idx;
    showToast("✅ تم تعديل الفيديو");
  } else {
    const num = sub.episodes.length + 1;
    sub.episodes.push({
      id: `${sub.id}-ep-${Date.now()}`,
      num, title, sub: subText, enSrc, arSrc, durEn, durAr: durEn, topics, tip
    });
    currentEpIdx = sub.episodes.length - 1;
    showToast("✅ تم إضافة الفيديو بنجاح");
  }
  saveDraft();
  closeModal("modal-episode");
  renderAll();
}

function deleteEpisode(idx, ev) {
  if (ev) ev.stopPropagation();
  const sub = getCurrentSubject();
  const ep = sub.episodes[idx];
  if (!confirm(`حذف الفيديو "${ep.title}"؟`)) return;
  sub.episodes.splice(idx, 1);
  sub.episodes.forEach((e, i) => e.num = i + 1);
  if (currentEpIdx >= sub.episodes.length) currentEpIdx = Math.max(0, sub.episodes.length - 1);
  saveDraft();
  renderAll();
  showToast("🗑️ تم حذف الفيديو");
}

/* ---------- Study Files CRUD ---------- */
async function handleStudyFilePick(input) {
  const file = input.files?.[0];
  if (!file) return;
  const mb = file.size / (1024 * 1024);
  const statusEl = document.getElementById("study-file-status");
  if (mb > 25) {
    statusEl.innerHTML = `<span style="color:var(--danger);">⚠️ حجم الملف ${mb.toFixed(1)} MB أكبر من 25 MB. ارفعه على Google Drive وحط الرابط تحت.</span>`;
    input.value = "";
    return;
  }
  statusEl.textContent = "⏳ جاري تجهيز الملف...";
  const base64 = await readFileAsBase64(file);
  const sub = getCurrentSubject();
  const repoPath = `files/${slugify(sub.id)}/${Date.now()}_${sanitizeFileName(file.name)}`;
  pendingUploads[repoPath] = {
    base64,
    blobUrl: URL.createObjectURL(file),
    name: file.name,
    size: mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`
  };
  document.getElementById("file-url").value = repoPath;
  document.getElementById("file-size").value = pendingUploads[repoPath].size;
  if (!document.getElementById("file-title").value) {
    document.getElementById("file-title").value = file.name.replace(/\.[^.]+$/, "");
  }
  const ext = file.name.split(".").pop().toLowerCase();
  const typeMap = { pdf: "pdf", ppt: "ppt", pptx: "ppt", doc: "doc", docx: "doc", zip: "zip", rar: "zip", java: "code", py: "code", js: "code", cpp: "code" };
  if (typeMap[ext]) document.getElementById("file-type").value = typeMap[ext];

  statusEl.innerHTML = `<span style="color:var(--success);">✅ جاهز للرفع: ${escapeHtml(file.name)} (${pendingUploads[repoPath].size})</span>`;
  updateAdminBadges();
}

function openFileModal(editIdx) {
  const isEdit = typeof editIdx === "number";
  document.getElementById("modal-file-title").textContent = isEdit ? "✏️ تعديل الملف" : "+ إضافة ملف للمادة";
  document.getElementById("file-edit-idx").value = isEdit ? String(editIdx) : "";
  document.getElementById("study-file-upload").value = "";
  document.getElementById("study-file-status").textContent = "هيتم حفظ الملف في فولدر files/ ورفعه على GitHub تلقائياً عند النشر (حتى 25 ميجا).";

  if (isEdit) {
    const f = getCurrentSubject().files[editIdx];
    document.getElementById("file-title").value = f.title || "";
    document.getElementById("file-type").value = f.type || "pdf";
    document.getElementById("file-size").value = f.size || "";
    document.getElementById("file-url").value = f.url || "";
    document.getElementById("file-desc").value = f.description || "";
  } else {
    document.getElementById("file-title").value = "";
    document.getElementById("file-type").value = "pdf";
    document.getElementById("file-size").value = "";
    document.getElementById("file-url").value = "";
    document.getElementById("file-desc").value = "";
  }
  openModal("modal-file");
}

function saveStudyFile(ev) {
  ev.preventDefault();
  const sub = getCurrentSubject();
  sub.files = sub.files || [];
  const editIdxRaw = document.getElementById("file-edit-idx").value;
  const item = {
    id: `file-${Date.now()}`,
    title: document.getElementById("file-title").value.trim(),
    type: document.getElementById("file-type").value,
    size: document.getElementById("file-size").value.trim(),
    url: document.getElementById("file-url").value.trim(),
    description: document.getElementById("file-desc").value.trim()
  };

  if (editIdxRaw !== "") {
    sub.files[Number(editIdxRaw)] = { ...sub.files[Number(editIdxRaw)], ...item };
    showToast("✅ تم تعديل الملف");
  } else {
    sub.files.push(item);
    showToast("✅ تم إضافة الملف للمادة");
  }
  saveDraft();
  closeModal("modal-file");
  renderAll();
}

function deleteStudyFile(idx) {
  const sub = getCurrentSubject();
  const f = sub.files[idx];
  if (!confirm(`حذف الملف "${f.title}"؟`)) return;
  sub.files.splice(idx, 1);
  saveDraft();
  renderAll();
  showToast("🗑️ تم حذف الملف");
}

/* ---------- Export, Discard & GitHub Auto-Publish ---------- */
function exportCoursesJson() {
  const blob = new Blob([JSON.stringify(siteData, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "courses.json";
  a.click();
  showToast("⬇️ تم تحميل courses.json — استبدل به data/courses.json واعمل git push");
}

function discardDraft() {
  if (!confirm("تجاهل كل التعديلات غير المنشورة والرجوع للنسخة الحالية؟")) return;
  localStorage.removeItem(STORAGE_KEYS.DRAFT);
  for (const k of Object.keys(pendingUploads)) delete pendingUploads[k];
  siteData = JSON.parse(JSON.stringify(liveData));
  hasUnsavedChanges = false;
  currentSubjectId = siteData.subjects[0]?.id || null;
  currentEpIdx = 0;
  renderAll();
  showToast("↺ تم الرجوع للنسخة الأصلية");
}

function openPublishModal() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.GH_CFG) || "{}");
  document.getElementById("gh-owner").value = saved.owner || "";
  document.getElementById("gh-repo").value = saved.repo || "";
  document.getElementById("gh-branch").value = saved.branch || "main";
  document.getElementById("gh-token").value = saved.token || "";
  document.getElementById("publish-status").style.display = "none";
  openModal("modal-publish");
}

async function githubPutFile({ owner, repo, branch, token, path, contentBase64, message }) {
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json"
  };

  // Check if file already exists to get its SHA
  let sha = undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  }

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify({ message, content: contentBase64, branch, sha })
  });

  if (!putRes.ok) {
    const errJson = await putRes.json().catch(() => ({}));
    throw new Error(errJson.message || `GitHub API error (${putRes.status})`);
  }
  return putRes.json();
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  bytes.forEach(b => binary += String.fromCharCode(b));
  return btoa(binary);
}

async function publishToGitHub(ev) {
  ev.preventDefault();
  const owner = document.getElementById("gh-owner").value.trim();
  const repo = document.getElementById("gh-repo").value.trim();
  const branch = document.getElementById("gh-branch").value.trim() || "main";
  const token = document.getElementById("gh-token").value.trim();
  const statusEl = document.getElementById("publish-status");
  const btn = document.getElementById("publish-submit-btn");

  localStorage.setItem(STORAGE_KEYS.GH_CFG, JSON.stringify({ owner, repo, branch, token }));

  btn.disabled = true;
  statusEl.style.display = "block";
  statusEl.className = "info-box";

  try {
    // 1. Upload any queued local files/videos first
    const uploadKeys = Object.keys(pendingUploads);
    for (let i = 0; i < uploadKeys.length; i++) {
      const repoPath = uploadKeys[i];
      statusEl.textContent = `⏳ جاري رفع الملف (${i + 1}/${uploadKeys.length}): ${pendingUploads[repoPath].name}...`;
      await githubPutFile({
        owner, repo, branch, token,
        path: repoPath,
        contentBase64: pendingUploads[repoPath].base64,
        message: `Upload ${repoPath} via Edit Mode`
      });
      delete pendingUploads[repoPath];
    }

    // 2. Commit updated data/courses.json
    statusEl.textContent = "⏳ جاري تحديث data/courses.json على GitHub...";
    const jsonStr = JSON.stringify(siteData, null, 2);
    await githubPutFile({
      owner, repo, branch, token,
      path: "data/courses.json",
      contentBase64: utf8ToBase64(jsonStr),
      message: "Update courses content via Edit Mode"
    });

    liveData = JSON.parse(jsonStr);
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
    hasUnsavedChanges = false;
    updateAdminBadges();

    statusEl.innerHTML = "✅ <b>تم النشر بنجاح على GitHub!</b><br/>Vercel هيحدث الموقع أوتوماتيك خلال 15–30 ثانية.";
    showToast("🚀 تم النشر على GitHub و Vercel بنجاح!");
  } catch (err) {
    statusEl.className = "info-box warn";
    statusEl.innerHTML = `❌ <b>فشل النشر:</b> ${escapeHtml(err.message)}<br/>تأكد من اسم الحساب، اسم الـ Repo، وصلاحية الـ Token (Contents: Read & Write).`;
  } finally {
    btn.disabled = false;
  }
}

init();
