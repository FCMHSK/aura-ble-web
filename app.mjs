/**
 * Ploom AURA Web App Controller — Apple HIG UI, Animations, Onboarding, & BLE Integration
 */
import { PloomBleClient } from './ble.mjs';
import {
  FOUR_MODES,
  createCustomProfile,
  findModeById,
  getChartSeries,
} from './heating.mjs';
import { HTML_LANG, I18N, LANG_ORDER, LANG_SHORT } from './i18n.mjs';

const STORAGE_KEYS = {
  onboarded: 'ploom.apple.onboarded.v1',
  color: 'ploom.apple.color.v1',
  theme: 'ploom.apple.theme.v1',
  lang: 'ploom.apple.lang.v1',
  usage: 'ploom.apple.usage.v1',
  demoMode: 'ploom.apple.demo.v1',
};

/** 6 Apple-inspired metallic shell finishes (exclusively in Settings tab) */
const SHELL_FINISHES = [
  {
    id: 'titanium',
    name: '月光银',
    light: '#E7E7EC',
    mid: '#C4C4CC',
    dark: '#93939D',
    filter: 'none',
  },
  {
    id: 'midnight',
    name: '曜石黑',
    light: '#4C4C52',
    mid: '#2E2E33',
    dark: '#19191C',
    filter: 'brightness(0.42) contrast(1.22)',
  },
  {
    id: 'desert',
    name: '沙漠金',
    light: '#EFE1CC',
    mid: '#D4BC9C',
    dark: '#A88E6E',
    filter: 'sepia(0.55) saturate(1.15) brightness(1.02) hue-rotate(-6deg)',
  },
  {
    id: 'sierra',
    name: '远峰蓝',
    light: '#BBD0E4',
    mid: '#87A9CA',
    dark: '#587899',
    filter: 'sepia(0.42) hue-rotate(175deg) saturate(1.45) brightness(0.96)',
  },
  {
    id: 'alpine',
    name: '苍岭绿',
    light: '#B5C7B7',
    mid: '#7E9982',
    dark: '#506954',
    filter: 'sepia(0.42) hue-rotate(82deg) saturate(1.1) brightness(0.93)',
  },
  {
    id: 'starlight-pink',
    name: '玫瑰金',
    light: '#F4DDE2',
    mid: '#DEBAC3',
    dark: '#B58D97',
    filter: 'sepia(0.38) hue-rotate(308deg) saturate(1.25) brightness(1.02)',
  },
];

const MODE_ICONS = {
  balanced: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="M8 12h8"/></svg>`,
  delicate: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 6.8c-4.5-.5-9.2 1.8-12.1 5.6-1.5 2-2.6 4.4-3.1 6.6 2.2-.5 4.6-1.6 6.6-3.1 3.8-2.9 6.1-7.6 5.6-12.1Z"/><path d="M5 19l7-7"/></svg>`,
  intense: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.8c.5 3.6 5.2 5.4 5.2 10.2a5.2 5.2 0 1 1-10.4 0c0-2.1 1-4.1 2.2-5.4.1 1.6 1 2.5 2 2.8-.4-2.4.1-5.1 1-7.6Z"/></svg>`,
  battery: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4.5 13h6.5L10 22l9.5-11H13l0-9Z"/></svg>`,
  custom: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2" fill="currentColor"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="11" cy="17" r="2" fill="currentColor"/></svg>`,
};

const ONBOARDING_STEPS = [
  {
    tag: '第 1 步 / 共 3 步',
    title: '让 Ploom AURA 进入配对模式',
    desc: '合上顶盖后长按按键约 3 秒，直到正面指示灯开始<strong>缓慢闪烁蓝光</strong>。',
    btn: '下一步',
  },
  {
    tag: '第 2 步 / 共 3 步',
    title: '在蓝牙列表中选择 Ploom AURA',
    desc: 'iPhone 请使用 <strong>Bluefy</strong> 浏览器（Mac 用 Chrome），点击连接并在弹窗中轻点 <strong>Ploom AURA</strong>。',
    btn: '下一步',
  },
  {
    tag: '第 3 步 / 共 3 步',
    title: '准备就绪，随时掌控',
    desc: '实时查看电量、盒盖与烟弹状态，一键切换 4 种加热模式并追踪每周使用统计。',
    btn: '开始体验',
  },
];

const ble = new PloomBleClient();

const uiState = {
  tab: 'home',
  isDemo: true,
  onboardingStep: 0,
  lang: LANG_ORDER.includes(localStorage.getItem(STORAGE_KEYS.lang))
    ? localStorage.getItem(STORAGE_KEYS.lang)
    : 'zh',
  colorId: localStorage.getItem(STORAGE_KEYS.color) || 'titanium',
  theme: localStorage.getItem(STORAGE_KEYS.theme) || 'auto',
  demoSim: {
    phase: 'idle', // 'idle' | 'open' | 'stick' | 'preheat' | 'heating' | 'charging'
    battery: 84,
    activeModeId: 'balanced',
    vibrating: false,
  },
  customBase: 'delicate',
  customTemp: 260,
  customDuration: 180,
  heatTimer: null,
  heatElapsedSec: 0,
  heatTargetTemp: 295,
  simSeqTimers: [],
  toastTimer: null,
  selectedChartDate: null,
};

const $ = (id) => document.getElementById(id);
const t = () => I18N[uiState.lang] || I18N.zh;

function setLanguage(lang, showConfirm = true) {
  if (!LANG_ORDER.includes(lang)) return;
  uiState.lang = lang;
  localStorage.setItem(STORAGE_KEYS.lang, lang);
  document.documentElement.lang = HTML_LANG[lang];

  applyStaticTranslations();
  renderModeTiles();
  renderColorSwatches();
  renderUsage();
  renderAll();
  setOnboardingStep(uiState.onboardingStep);
  if (!$('custom-sheet-overlay').classList.contains('is-hidden')) {
    renderCustomCurveCanvas();
  }
  if (showConfirm) showToast(t().toastLangSwitched);
}

function applyStaticTranslations() {
  const s = t();
  $('btn-nav-lang').textContent = LANG_SHORT[uiState.lang];
  $('btn-nav-lang').setAttribute('aria-label', s.ariaLang);
  $('btn-open-guide').setAttribute('aria-label', s.ariaGuide);

  // Home
  const homeH1 = document.querySelector('#view-home .large-title');
  if (homeH1) homeH1.textContent = s.homeTitle;
  $('home-subtitle').textContent = s.homeSubtitle;
  const demoLabel = document.querySelector('.demo-sim-label');
  if (demoLabel) demoLabel.textContent = s.demoLabel;
  const simBtns = { idle: s.simIdle, open: s.simOpen, stick: s.simStick, heating: s.simHeating, charging: s.simCharging };
  document.querySelectorAll('#demo-state-segment .seg-btn').forEach((btn) => {
    if (simBtns[btn.dataset.sim]) btn.textContent = simBtns[btn.dataset.sim];
  });
  const modesTitle = document.querySelector('.modes-card .card-title');
  if (modesTitle) modesTitle.textContent = s.modesTitle;
  const writeMeta = document.querySelector('#write-progress-wrap .heat-progress-meta span');
  if (writeMeta) writeMeta.textContent = s.writingProfile;
  const usageTitle = document.querySelector('.usage-card .card-title');
  if (usageTitle) usageTitle.textContent = s.usageTitle;
  const healthNote = $('health-footnote');
  if (healthNote) healthNote.textContent = s.healthNotice;

  // Stats
  const statsH1 = document.querySelector('#view-stats .large-title');
  if (statsH1) statsH1.textContent = s.statsTitle;
  const statsSub = document.querySelector('#view-stats .page-subtitle');
  if (statsSub) statsSub.textContent = s.statsSubtitle;
  const kpiCards = document.querySelectorAll('.stat-kpi');
  if (kpiCards[0]) {
    kpiCards[0].querySelector('.kpi-label').textContent = s.kpiToday;
    kpiCards[0].querySelector('.kpi-unit').textContent = s.unitStick;
  }
  if (kpiCards[1]) {
    kpiCards[1].querySelector('.kpi-label').textContent = s.kpiWeek;
    kpiCards[1].querySelector('.kpi-unit').textContent = s.unitStick;
  }
  if (kpiCards[2]) {
    kpiCards[2].querySelector('.kpi-label').textContent = s.kpiAvg;
    kpiCards[2].querySelector('.kpi-unit').textContent = s.unitStickDay;
  }
  const trendTitle = document.querySelector('#view-stats .apple-card .card-title');
  if (trendTitle) trendTitle.textContent = s.trendTitle;
  if (!uiState.selectedChartDate) $('stats-selected-day').textContent = s.trendHint;
  const dailyHdr = document.querySelector('#view-stats .list-section-header');
  if (dailyHdr) dailyHdr.textContent = s.dailyListHeader;

  // Settings
  const setH1 = document.querySelector('#view-settings .large-title');
  if (setH1) setH1.textContent = s.settingsTitle;
  const setSub = document.querySelector('#view-settings .page-subtitle');
  if (setSub) setSub.textContent = s.settingsSubtitle;
  const colorTitle = document.querySelector('#view-settings .settings-group-header .card-title');
  if (colorTitle) colorTitle.textContent = s.colorTitle;
  $('settings-theme-title').textContent = s.themeTitle;
  const themeBtns = { auto: s.themeAuto, light: s.themeLight, dark: s.themeDark };
  document.querySelectorAll('#theme-segment .seg-btn').forEach((btn) => {
    if (themeBtns[btn.dataset.themeVal]) btn.textContent = themeBtns[btn.dataset.themeVal];
  });
  $('settings-lang-title').textContent = s.langTitle;
  document.querySelectorAll('#lang-segment .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.langVal === uiState.lang);
  });
  const replaySpan = document.querySelector('#btn-replay-onboarding span');
  if (replaySpan) replaySpan.textContent = s.replayGuide;
  const discLabel = $('settings-disclaimer-label');
  if (discLabel) discLabel.textContent = s.disclaimerRow;
  const footerText = $('footer-disclaimer-text');
  if (footerText) footerText.textContent = s.footerNotice;
  const footerLink = $('btn-footer-disclaimer');
  if (footerLink) footerLink.textContent = s.footerLink;
  $('disclaimer-sheet-title').textContent = s.disclaimerTitle;
  $('btn-close-disclaimer').textContent = s.disclaimerDone;
  $('btn-ok-disclaimer').textContent = s.disclaimerAck;
  $('disclaimer-body').innerHTML = s.disclaimerItems
    .map((item) => `<div class="disclaimer-item"><strong>${item.title}</strong><span>${item.text}</span></div>`)
    .join('');
  const resetSpan = document.querySelector('#btn-reset-usage span');
  if (resetSpan) resetSpan.textContent = s.resetUsage;
  const infoHdr = document.querySelector('#view-settings .list-section-header');
  if (infoHdr) infoHdr.textContent = s.infoHeader;
  const infoRows = document.querySelectorAll('#view-settings .list-row-static > span:first-child');
  if (infoRows[0]) infoRows[0].textContent = s.infoMethod;
  if (infoRows[1]) infoRows[1].textContent = s.infoModel;
  if (infoRows[2]) infoRows[2].textContent = s.infoFirmware;

  // Bottom tab bar
  const tabMap = { home: s.tabHome, stats: s.tabStats, settings: s.tabSettings };
  document.querySelectorAll('.tab-item').forEach((btn) => {
    const label = btn.querySelector('span');
    if (label && tabMap[btn.dataset.target]) label.textContent = tabMap[btn.dataset.target];
  });

  // Onboarding static labels
  const pickerHead = document.querySelector('.mock-picker-head');
  if (pickerHead) pickerHead.textContent = s.obPickerHead;
  const pickerReady = document.querySelector('.mock-picker-item.is-selected .mock-signal');
  if (pickerReady) pickerReady.textContent = s.obPickerReady;
  const pickerOther = document.querySelector('.mock-picker-item:not(.is-selected) .mock-dev-name');
  if (pickerOther) pickerOther.textContent = s.obPickerOther;
  $('btn-ob-connect').textContent = s.obConnectBtn;
  $('btn-ob-demo').textContent = s.obDemoBtn;

  // Custom curve sheet
  $('custom-sheet-title').textContent = s.customTitle;
  $('btn-close-custom').textContent = s.customDone;
  const ctrlLabels = document.querySelectorAll('#custom-sheet-overlay .control-label-row > span:first-child');
  if (ctrlLabels[0]) ctrlLabels[0].textContent = s.customBase;
  if (ctrlLabels[1]) ctrlLabels[1].textContent = s.customTemp;
  if (ctrlLabels[2]) ctrlLabels[2].textContent = s.customDur;
  document.querySelectorAll('#custom-base-segment .seg-btn').forEach((btn) => {
    if (s.modeNames[btn.dataset.base]) btn.textContent = s.modeNames[btn.dataset.base];
  });
  $('btn-apply-custom').textContent = s.customApply;
}

/* ==================== Usage Storage Helpers ==================== */
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLast7Days() {
  const s = t();
  const days = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - offset);
    days.push({
      key: dateKey(dt),
      label: offset === 0 ? s.todayLabel : `${s.weekdayPrefix}${s.weekdays[dt.getDay()]}`,
      shortDate: `${dt.getMonth() + 1}/${dt.getDate()}`,
      isToday: offset === 0,
    });
  }
  return days;
}

function loadRealUsageMap() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.usage) || '{}');
  } catch {
    return {};
  }
}

function saveRealUsageMap(map) {
  try {
    localStorage.setItem(STORAGE_KEYS.usage, JSON.stringify(map));
  } catch {}
}

function incrementTodayUsage() {
  const map = loadRealUsageMap();
  const today = dateKey(new Date());
  map[today] = (map[today] || 0) + 1;
  saveRealUsageMap(map);
  renderUsage();
}

function getActiveUsageSeries() {
  const days = getLast7Days();
  if (uiState.isDemo) {
    const sample = [5, 4, 6, 3, 7, 5, 4];
    return days.map((d, idx) => ({ ...d, count: sample[idx] }));
  }
  const map = loadRealUsageMap();
  return days.map((d) => ({ ...d, count: Number(map[d.key] || 0) }));
}

/* ==================== Toast & Banner ==================== */
function showToast(message) {
  const el = $('apple-toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(uiState.toastTimer);
  uiState.toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2400);
}

function showBanner(message) {
  if (!message) {
    $('status-banner').classList.add('is-hidden');
    return;
  }
  $('status-banner-text').textContent = message;
  $('status-banner').classList.remove('is-hidden');
}

/* ==================== Shell Finish & Theme ==================== */
function applyShellFinish(colorId) {
  const finish = SHELL_FINISHES.find((c) => c.id === colorId) || SHELL_FINISHES[0];
  uiState.colorId = finish.id;
  localStorage.setItem(STORAGE_KEYS.color, finish.id);

  const root = document.documentElement.style;
  root.setProperty('--shell-light', finish.light);
  root.setProperty('--shell-mid', finish.mid);
  root.setProperty('--shell-dark', finish.dark);
  root.setProperty('--shell-filter', finish.filter);

  const colorName = t().colorNames[finish.id] || finish.name;
  $('selected-color-label').textContent = t().colorCurrent(colorName);
  document.querySelectorAll('.swatch-btn').forEach((btn) => {
    const active = btn.dataset.colorId === finish.id;
    btn.classList.toggle('is-selected', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

function renderColorSwatches() {
  const grid = $('color-swatch-grid');
  grid.innerHTML = SHELL_FINISHES.map(
    (c) => `
      <button type="button" class="swatch-btn" data-color-id="${c.id}" role="radio" aria-checked="false">
        <span class="swatch-dot" style="background: linear-gradient(135deg, ${c.light}, ${c.mid}, ${c.dark});"></span>
        <span class="swatch-name">${t().colorNames[c.id] || c.name}</span>
      </button>
    `
  ).join('');

  grid.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyShellFinish(btn.dataset.colorId);
      const name = t().colorNames[btn.dataset.colorId] || btn.dataset.colorId;
      showToast(t().toastColor(name));
    });
  });

  applyShellFinish(uiState.colorId);
}

function applyTheme(theme) {
  uiState.theme = theme;
  localStorage.setItem(STORAGE_KEYS.theme, theme);
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelectorAll('#theme-segment .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.themeVal === theme);
  });
}

/* ==================== Heating Animation Loop ==================== */
function stopHeatingTimer() {
  if (uiState.heatTimer) {
    clearInterval(uiState.heatTimer);
    uiState.heatTimer = null;
  }
}

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function startHeatingSimulation() {
  stopHeatingTimer();
  uiState.heatElapsedSec = 0;

  const activeModeId = getCurrentModeId();
  const targetMap = { balanced: 295, delicate: 280, intense: 320, battery: 265, custom: uiState.customTemp };
  uiState.heatTargetTemp = targetMap[activeModeId] || 295;

  const totalSession = 270; // 4:30
  const preheatSec = 10;

  const tick = () => {
    uiState.heatElapsedSec += 1;
    const isPreheating = uiState.heatElapsedSec <= preheatSec;
    const pct = isPreheating
      ? Math.min(100, Math.round((uiState.heatElapsedSec / preheatSec) * 100))
      : Math.max(0, Math.round(((totalSession - uiState.heatElapsedSec) / (totalSession - preheatSec)) * 100));

    const currentTemp = isPreheating
      ? Math.round(32 + ((uiState.heatTargetTemp - 32) * uiState.heatElapsedSec) / preheatSec)
      : uiState.heatTargetTemp - Math.round(Math.sin(uiState.heatElapsedSec * 0.4) * 2);

    $('hero-temp-num').textContent = String(currentTemp);
    $('hero-timer-chip').textContent = formatTimer(totalSession - uiState.heatElapsedSec);
    $('heat-progress-title').textContent = isPreheating ? t().heatTitlePreheat : t().heatTitleHold;
    $('heat-progress-pct').textContent = isPreheating ? t().heatPctPreheat(pct) : t().heatPctRemain(pct);

    const ringCirc = 2 * Math.PI * 54; // ~339.29
    const ringEl = $('heat-ring-fill');
    if (ringEl) {
      ringEl.style.strokeDasharray = `${ringCirc}`;
      ringEl.style.strokeDashoffset = `${ringCirc * (1 - pct / 100)}`;
    }

    if (uiState.isDemo && uiState.demoSim.phase === 'heating') {
      $('hero-phase-label').textContent = isPreheating ? t().phasePreheat : t().phaseHeating;
    }

    if (uiState.heatElapsedSec >= totalSession) {
      stopHeatingTimer();
      if (uiState.isDemo) {
        setDemoPhase('open');
        showToast(t().toastHeatDone);
      }
    }
  };

  tick();
  uiState.heatTimer = setInterval(tick, 1000);
}

function triggerStickInsertionFX() {
  const fx = $('insert-fx');
  fx.classList.remove('is-bursting');
  void fx.offsetWidth;
  fx.classList.add('is-bursting');

  const rig = $('hd-aura-rig');
  if (rig) {
    rig.classList.remove('is-seating');
    void rig.offsetWidth;
    rig.classList.add('is-seating');
  }
}

/* ==================== Core Snapshot & UI Rendering ==================== */
function getCurrentModeId() {
  return uiState.isDemo ? uiState.demoSim.activeModeId : ble.state.activeModeId;
}

function getEffectiveDeviceSnapshot() {
  if (uiState.isDemo) {
    const p = uiState.demoSim.phase;
    const lidOpen = p === 'open' || p === 'stick' || p === 'preheat' || p === 'heating';
    const stickInserted = p === 'stick' || p === 'preheat' || p === 'heating';
    return {
      link: 'demo',
      deviceName: 'Ploom AURA（演示）',
      battery: uiState.demoSim.battery,
      charging: p === 'charging',
      lidOpen,
      stickInserted,
      phase: p,
      activeModeId: uiState.demoSim.activeModeId,
      vibrating: uiState.demoSim.vibrating,
      writingProfile: false,
      writeProgress: 0,
      model: 'Ploom AURA',
      firmware: 'Demo 1.1.11',
    };
  }
  const s = ble.state;
  return {
    link: s.link,
    deviceName: s.deviceName || 'Ploom AURA',
    battery: s.battery,
    charging: s.charging,
    lidOpen: s.lidOpen,
    stickInserted: s.stickInserted,
    phase: s.heatingPhase,
    activeModeId: s.activeModeId,
    vibrating: s.vibrating,
    writingProfile: s.writingProfile,
    writeProgress: s.writeProgress,
    model: s.model || 'Ploom AURA',
    firmware: s.firmware || '—',
  };
}

function renderAll() {
  const snap = getEffectiveDeviceSnapshot();

  const s = t();
  // 1. Top Nav Connection Pill
  const pill = $('nav-conn-pill');
  const navText = $('nav-conn-text');
  const connectBtnText = $('btn-nav-connect-text');

  if (uiState.isDemo) {
    pill.dataset.state = 'demo';
    navText.textContent = s.navDemo;
    connectBtnText.textContent = s.navConnectReal;
  } else if (snap.link === 'ready') {
    pill.dataset.state = 'ready';
    navText.textContent = s.navConnected;
    connectBtnText.textContent = s.navDisconnect;
  } else if (snap.link === 'connecting') {
    pill.dataset.state = 'connecting';
    navText.textContent = s.navConnecting;
    connectBtnText.textContent = s.navConnecting;
  } else {
    pill.dataset.state = 'idle';
    navText.textContent = s.navIdle;
    connectBtnText.textContent = s.navConnect;
  }

  // 2. Hero Device Visual & Phase
  const hero = $('hero-card');
  const stage = $('device-stage');
  hero.dataset.phase = snap.phase;
  stage.dataset.phase = snap.phase;
  stage.dataset.lid = snap.lidOpen ? 'open' : 'closed';
  stage.dataset.stick = snap.stickInserted ? 'inserted' : 'none';

  const phaseTextMap = {
    idle: s.phaseIdle,
    open: s.phaseOpen,
    stick: s.phaseStick,
    preheat: s.phasePreheat,
    heating: s.phaseHeating,
    charging: s.phaseCharging,
    alert: s.phaseAlert,
  };
  $('hero-phase-label').textContent = phaseTextMap[snap.phase] || s.phaseIdle;

  const isHeating = snap.phase === 'preheat' || snap.phase === 'heating';
  if (isHeating && !uiState.heatTimer) {
    startHeatingSimulation();
  } else if (!isHeating) {
    stopHeatingTimer();
  }

  // Show/hide demo simulator bar
  $('demo-sim-wrap').classList.toggle('is-hidden', !uiState.isDemo);

  // 3. Integrated Battery Ring inside Hero Card (r = 18 -> circumference ~113.1)
  const pct = snap.battery ?? 0;
  const circumference = 2 * Math.PI * 18;
  const offset = circumference * (1 - pct / 100);
  const ring = $('battery-ring-fill');
  ring.style.strokeDasharray = `${circumference}`;
  ring.style.strokeDashoffset = snap.battery === null ? `${circumference}` : `${offset}`;
  ring.style.stroke =
    snap.charging || pct > 25 ? 'var(--green)' : pct > 15 ? 'var(--orange)' : 'var(--red)';

  $('battery-value').textContent = snap.battery === null ? '--' : String(pct);
  $('battery-bolt').classList.toggle('is-hidden', !snap.charging);
  $('battery-status-text').textContent = snap.charging
    ? s.battCharging
    : snap.battery === null
      ? s.battWaiting
      : pct >= 50
        ? s.battFull
        : pct >= 20
          ? s.battMedium
          : s.battLow;
  $('battery-health-text').textContent =
    snap.battery === null ? s.battEstimateWaiting : s.battEstimate(Math.max(1, Math.round(pct / 5)));

  const findBtn = $('btn-find-device');
  findBtn.textContent = snap.vibrating ? s.stopVibrate : s.findDevice;
  findBtn.classList.toggle('is-active', snap.vibrating);

  // 5. 5 Heating Modes Grid & Write Progress
  $('write-progress-wrap').classList.toggle('is-hidden', !snap.writingProfile);
  if (snap.writingProfile) {
    $('write-progress-pct').textContent = `${snap.writeProgress}%`;
    $('write-progress-fill').style.width = `${snap.writeProgress}%`;
  }

  const modeName = s.modeNames[snap.activeModeId] || s.modeNames.balanced;
  const modeSub =
    snap.activeModeId === 'custom'
      ? s.customSub(uiState.customTemp, uiState.customDuration)
      : s.modeSubs[snap.activeModeId] || s.modeSubs.balanced;
  $('mode-active-desc').textContent = s.modeActiveDesc(modeName, modeSub);
  const modeChip = $('hero-mode-chip');
  if (modeChip) modeChip.textContent = s.modeChip(modeName);

  document.querySelectorAll('.mode-tile').forEach((tile) => {
    const selected = tile.dataset.modeId === snap.activeModeId;
    tile.classList.toggle('is-selected', selected);
    tile.setAttribute('aria-checked', String(selected));
  });

  // 6. Settings Info
  $('toggle-demo-label').textContent = uiState.isDemo ? s.toggleToReal : s.toggleToDemo;
  $('info-browser-mode').textContent = ble.isBluefy
    ? s.browserBluefy
    : ble.isSupported
      ? s.browserSupported
      : s.browserUnsupported;
  $('info-model').textContent = snap.model;
  $('info-firmware').textContent = snap.firmware;
}

/* ==================== 5 Heating Modes Rendering (4 presets + Custom Curve) ==================== */
function openCustomCurveSheet() {
  $('custom-sheet-overlay').classList.remove('is-hidden');
  requestAnimationFrame(renderCustomCurveCanvas);
}

function renderModeTiles() {
  const grid = $('mode-grid');
  const allOptions = [
    ...FOUR_MODES,
    { id: 'custom', name: '自定义', accent: 'purple' },
  ];
  grid.innerHTML = allOptions
    .map(
      (m) => `
      <button type="button" class="mode-tile" data-mode-id="${m.id}" data-accent="${m.accent}" role="radio" aria-checked="false">
        <span class="mode-icon">${MODE_ICONS[m.id]}</span>
        <span class="mode-name">${t().modeNames[m.id] || m.name}</span>
      </button>
    `
    )
    .join('');

  grid.querySelectorAll('.mode-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      if (tile.dataset.modeId === 'custom') {
        openCustomCurveSheet();
      } else {
        handleSelectMode(tile.dataset.modeId);
      }
    });
  });
}

async function handleSelectMode(modeId) {
  const profile = findModeById(modeId);
  const name = t().modeNames[profile.id] || profile.name;
  if (uiState.isDemo) {
    uiState.demoSim.activeModeId = profile.id;
    renderAll();
    showToast(t().toastModeDemo(name));
    return;
  }

  if (ble.state.link !== 'ready') {
    showToast(t().toastConnectFirst);
    return;
  }

  try {
    showToast(t().toastWritingMode(name));
    await ble.writeProfile(profile);
    showToast(t().toastModeApplied(name));
  } catch (err) {
    showBanner(err.message || t().errWriteMode);
  }
}

/* ==================== 7-Day Usage Charts ==================== */
function renderUsage() {
  const series = getActiveUsageSeries();
  const total = series.reduce((sum, d) => sum + d.count, 0);
  const avg = (total / 7).toFixed(1);
  const todayCount = series[series.length - 1]?.count ?? 0;
  const maxVal = Math.max(4, ...series.map((d) => d.count));

  const s = t();
  $('usage-home-summary').textContent = s.usageSummary(total, avg);
  $('usage-today-badge').textContent = s.usageTodayBadge(todayCount);
  $('stats-kpi-today').textContent = String(todayCount);
  $('stats-kpi-week').textContent = String(total);
  $('stats-kpi-avg').textContent = avg;

  const renderChartInto = (container) => {
    container.innerHTML = series
      .map((d) => {
        const hPct = Math.max(8, Math.round((d.count / maxVal) * 100));
        const cls = [
          'bar-col',
          d.isToday ? 'is-today' : '',
          uiState.selectedChartDate === d.key ? 'is-picked' : '',
        ]
          .filter(Boolean)
          .join(' ');
        return `
          <button type="button" class="${cls}" data-date="${d.key}" aria-label="${d.label} ${s.stickCount(d.count)}">
            <span class="bar-count">${d.count}</span>
            <span class="bar-track">
              <span class="bar-fill" style="height: ${hPct}%"></span>
            </span>
            <span class="bar-day">${d.label}</span>
          </button>
        `;
      })
      .join('');

    container.querySelectorAll('.bar-col').forEach((col) => {
      col.addEventListener('click', () => {
        const hit = series.find((x) => x.key === col.dataset.date);
        if (!hit) return;
        uiState.selectedChartDate = hit.key;
        $('stats-selected-day').textContent = s.trendDayDetail(hit.shortDate, hit.label, hit.count);
        renderUsage();
      });
    });
  };

  renderChartInto($('home-week-chart'));
  renderChartInto($('stats-week-chart'));

  $('stats-daily-list').innerHTML = series
    .slice()
    .reverse()
    .map(
      (d) => `
        <div class="list-row-static">
          <span>${d.shortDate} · ${d.label}</span>
          <strong class="list-val">${s.stickCount(d.count)}</strong>
        </div>
      `
    )
    .join('');
}

/* ==================== Custom Heating Curve Canvas ==================== */
function renderCustomCurveCanvas() {
  const profile = createCustomProfile(uiState.customBase, uiState.customTemp, uiState.customDuration);
  if (!profile) return;
  const { points, totalSeconds, peakTemp } = getChartSeries(profile);

  $('custom-temp-val').textContent = `${uiState.customTemp} °C`;
  $('custom-dur-val').textContent = t().customDurVal(uiState.customDuration);
  $('curve-caption').textContent = t().customCaption(peakTemp, totalSeconds);

  const canvas = $('curve-canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(280, rect.width || 340);
  const h = 132;
  canvas.width = w * dpr;
  canvas.height = h * dpr;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { top: 14, right: 14, bottom: 22, left: 36 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const minT = 200;
  const maxT = 330;

  const styles = getComputedStyle(document.documentElement);
  const sepColor = styles.getPropertyValue('--separator').trim() || 'rgba(128,128,128,0.2)';
  const labelColor = styles.getPropertyValue('--label-secondary').trim() || '#8e8e93';
  const accentColor = styles.getPropertyValue('--orange').trim() || '#ff9500';

  // Horizontal grid lines
  ctx.font = '10px -apple-system, sans-serif';
  ctx.fillStyle = labelColor;
  ctx.strokeStyle = sepColor;
  ctx.lineWidth = 1;
  [220, 270, 320].forEach((temp) => {
    const y = pad.top + plotH * (1 - (temp - minT) / (maxT - minT));
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(w - pad.right, y);
    ctx.stroke();
    ctx.fillText(`${temp}°`, 4, y + 3.5);
  });

  if (!points.length || !totalSeconds) return;

  const toX = (t) => pad.left + (t / totalSeconds) * plotW;
  const toY = (temp) =>
    pad.top + plotH * (1 - (Math.max(minT, Math.min(maxT, temp)) - minT) / (maxT - minT));

  // Gradient fill under curve
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
  grad.addColorStop(0, 'rgba(255, 149, 0, 0.28)');
  grad.addColorStop(1, 'rgba(255, 149, 0, 0.01)');

  ctx.beginPath();
  ctx.moveTo(toX(points[0].t), pad.top + plotH);
  points.forEach((p) => ctx.lineTo(toX(p.t), toY(p.temp)));
  ctx.lineTo(toX(points[points.length - 1].t), pad.top + plotH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp stroke line
  ctx.beginPath();
  points.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(toX(p.t), toY(p.temp));
    else ctx.lineTo(toX(p.t), toY(p.temp));
  });
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // X-axis labels
  ctx.fillStyle = labelColor;
  ctx.fillText('0s', pad.left, h - 5);
  ctx.fillText(`${totalSeconds}s`, w - pad.right - 26, h - 5);
}

/* ==================== Demo Simulator (Choreographed Multi-Step Transitions) ==================== */
function clearSimSequence() {
  uiState.simSeqTimers.forEach((id) => clearTimeout(id));
  uiState.simSeqTimers = [];
}

function setDemoButtonActive(phaseKey) {
  document.querySelectorAll('#demo-state-segment .seg-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.sim === phaseKey);
  });
}

function setDemoPhase(nextPhase) {
  clearSimSequence();
  const prevPhase = uiState.demoSim.phase;
  setDemoButtonActive(nextPhase);

  // 1. Choreographed transition INTO "heating" from any of the other 4 states
  if (nextPhase === 'heating' && prevPhase !== 'heating') {
    if (prevPhase === 'stick') {
      $('hd-aura-rig')?.classList.remove('is-seating');
      uiState.demoSim.phase = 'heating';
      startHeatingSimulation();
      renderAll();
      return;
    }

    if (prevPhase === 'open') {
      uiState.demoSim.phase = 'stick';
      renderAll();
      triggerStickInsertionFX();
      uiState.simSeqTimers.push(
        setTimeout(() => {
          $('hd-aura-rig')?.classList.remove('is-seating');
          uiState.demoSim.phase = 'heating';
          startHeatingSimulation();
          renderAll();
        }, 500)
      );
      return;
    }

    // From 'idle' or 'charging': Open lid -> Insert stick -> Slide right & heat
    uiState.demoSim.phase = 'open';
    renderAll();
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'stick';
        renderAll();
        triggerStickInsertionFX();
      }, 360)
    );
    uiState.simSeqTimers.push(
      setTimeout(() => {
        $('hd-aura-rig')?.classList.remove('is-seating');
        uiState.demoSim.phase = 'heating';
        startHeatingSimulation();
        renderAll();
      }, 880)
    );
    return;
  }

  // 2. Choreographed transition INTO "charging" — always close the lid smoothly first!
  if (nextPhase === 'charging' && prevPhase !== 'charging') {
    if (prevPhase === 'idle') {
      uiState.demoSim.phase = 'charging';
      renderAll();
      showToast(t().toastCharging);
      return;
    }

    if (prevPhase === 'open') {
      // Beat 1: Close lid -> Beat 2: Plug in charger
      uiState.demoSim.phase = 'idle';
      renderAll();
      uiState.simSeqTimers.push(
        setTimeout(() => {
          uiState.demoSim.phase = 'charging';
          renderAll();
          showToast(t().toastCharging);
        }, 420)
      );
      return;
    }

    // From 'stick' or 'heating': Retract stick & re-center -> Close lid -> Plug in charger
    uiState.demoSim.phase = 'open';
    renderAll();
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'idle';
        renderAll();
      }, 360)
    );
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'charging';
        renderAll();
        showToast(t().toastCharging);
      }, 780)
    );
    return;
  }

  // 3. Choreographed transition INTO "idle" (close): retract stick first if present
  if (nextPhase === 'idle' && (prevPhase === 'stick' || prevPhase === 'heating')) {
    uiState.demoSim.phase = 'open';
    renderAll();
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'idle';
        renderAll();
      }, 340)
    );
    return;
  }

  // 4. Smoothly open lid first if jumping directly from idle/charging to stick
  if (nextPhase === 'stick' && (prevPhase === 'idle' || prevPhase === 'charging')) {
    uiState.demoSim.phase = 'open';
    renderAll();
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'stick';
        renderAll();
        triggerStickInsertionFX();
        showToast(t().toastStickIn);
      }, 360)
    );
    return;
  }

  uiState.demoSim.phase = nextPhase;

  if (nextPhase === 'stick' && prevPhase !== 'stick') {
    triggerStickInsertionFX();
    showToast(t().toastStickIn);
  } else if (nextPhase === 'open') {
    showToast(t().toastLidOpen);
  } else if (nextPhase === 'charging') {
    showToast(t().toastCharging);
  }

  renderAll();
}

/* ==================== First-Launch Animated Onboarding ==================== */
function setOnboardingStep(index) {
  const steps = t().obSteps;
  uiState.onboardingStep = Math.max(0, Math.min(steps.length - 1, index));
  const step = steps[uiState.onboardingStep];

  $('ob-step-tag').textContent = step.tag;
  $('ob-title').textContent = step.title;
  $('ob-desc').innerHTML = step.desc;
  $('btn-ob-next').textContent = step.btn;

  document.querySelectorAll('.ob-visual').forEach((el) => {
    el.classList.toggle('is-active', Number(el.dataset.obStep) === uiState.onboardingStep);
  });
  document.querySelectorAll('.ob-dot').forEach((dot) => {
    dot.classList.toggle('is-active', Number(dot.dataset.dot) === uiState.onboardingStep);
  });
}

function openOnboarding() {
  setOnboardingStep(0);
  $('onboarding-overlay').classList.remove('is-hidden');
}

function closeOnboarding() {
  localStorage.setItem(STORAGE_KEYS.onboarded, '1');
  $('onboarding-overlay').classList.add('is-hidden');
}

/* ==================== Bluetooth Connect Flow ==================== */
async function triggerBleConnect() {
  showBanner(null);
  uiState.isDemo = false;
  renderAll();
  try {
    const ok = await ble.connect();
    if (ok) {
      closeOnboarding();
      showToast(t().toastConnected);
    } else {
      // User cancelled picker — return gracefully
      renderAll();
    }
  } catch (err) {
    showBanner(err.message || t().errConnect);
    renderAll();
  }
}

/* ==================== Navigation & Event Wiring ==================== */
function switchTab(tabName) {
  uiState.tab = tabName;
  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('is-active', sec.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.target === tabName);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function wireEvents() {
  // Bottom Tab Bar
  document.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.target));
  });

  // Top Nav Actions
  $('btn-nav-lang').addEventListener('click', () => {
    const nextIdx = (LANG_ORDER.indexOf(uiState.lang) + 1) % LANG_ORDER.length;
    setLanguage(LANG_ORDER[nextIdx]);
  });
  $('btn-open-guide').addEventListener('click', openOnboarding);
  $('btn-nav-connect').addEventListener('click', () => {
    if (!uiState.isDemo && ble.state.link === 'ready') {
      ble.disconnect();
      showToast(t().toastDisconnected);
      renderAll();
    } else {
      triggerBleConnect();
    }
  });
  $('status-banner-close').addEventListener('click', () => showBanner(null));

  // Demo Simulator Segmented Control
  document.querySelectorAll('#demo-state-segment .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setDemoPhase(btn.dataset.sim));
  });

  // Find Device Vibration
  $('btn-find-device').addEventListener('click', async () => {
    if (uiState.isDemo) {
      uiState.demoSim.vibrating = !uiState.demoSim.vibrating;
      renderAll();
      showToast(uiState.demoSim.vibrating ? t().toastVibOn : t().toastVibOff);
      return;
    }
    if (ble.state.link !== 'ready') {
      showToast(t().toastConnectFirst);
      return;
    }
    await ble.toggleFindDevice();
  });

  // Onboarding Controls
  $('btn-ob-next').addEventListener('click', () => {
    if (uiState.onboardingStep < t().obSteps.length - 1) {
      setOnboardingStep(uiState.onboardingStep + 1);
    } else {
      closeOnboarding();
    }
  });
  $('btn-ob-connect').addEventListener('click', triggerBleConnect);
  $('btn-ob-demo').addEventListener('click', () => {
    uiState.isDemo = true;
    closeOnboarding();
    renderAll();
    renderUsage();
    showToast(t().toastDemoEntered);
  });
  document.querySelectorAll('.ob-dot').forEach((dot) => {
    dot.addEventListener('click', () => setOnboardingStep(Number(dot.dataset.dot)));
  });

  // Custom Heating Curve Sheet
  $('btn-close-custom').addEventListener('click', () => {
    $('custom-sheet-overlay').classList.add('is-hidden');
  });
  $('custom-sheet-overlay').addEventListener('click', (e) => {
    if (e.target === $('custom-sheet-overlay')) {
      $('custom-sheet-overlay').classList.add('is-hidden');
    }
  });

  document.querySelectorAll('#custom-base-segment .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.customBase = btn.dataset.base;
      document.querySelectorAll('#custom-base-segment .seg-btn').forEach((b) => {
        b.classList.toggle('is-active', b === btn);
      });
      renderCustomCurveCanvas();
    });
  });

  $('custom-temp-slider').addEventListener('input', (e) => {
    uiState.customTemp = Number(e.target.value);
    renderCustomCurveCanvas();
  });
  $('custom-dur-slider').addEventListener('input', (e) => {
    uiState.customDuration = Number(e.target.value);
    renderCustomCurveCanvas();
  });

  $('btn-apply-custom').addEventListener('click', async () => {
    const profile = createCustomProfile(uiState.customBase, uiState.customTemp, uiState.customDuration);
    if (!profile) return;
    $('custom-sheet-overlay').classList.add('is-hidden');
    if (uiState.isDemo) {
      uiState.demoSim.activeModeId = 'custom';
      renderAll();
      showToast(t().toastCustomDemo(uiState.customTemp, uiState.customDuration));
      return;
    }
    if (ble.state.link !== 'ready') {
      showToast(t().toastCustomConnectFirst);
      return;
    }
    try {
      await ble.writeProfile(profile);
      showToast(t().toastCustomApplied);
    } catch (err) {
      showBanner(err.message || t().errWriteCustom);
    }
  });

  // Settings Actions
  document.querySelectorAll('#theme-segment .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeVal));
  });
  document.querySelectorAll('#lang-segment .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.langVal));
  });
  $('btn-replay-onboarding').addEventListener('click', openOnboarding);
  const openDisclaimer = () => $('disclaimer-sheet-overlay').classList.remove('is-hidden');
  const closeDisclaimer = () => $('disclaimer-sheet-overlay').classList.add('is-hidden');
  $('btn-open-disclaimer').addEventListener('click', openDisclaimer);
  $('btn-footer-disclaimer').addEventListener('click', openDisclaimer);
  $('btn-close-disclaimer').addEventListener('click', closeDisclaimer);
  $('btn-ok-disclaimer').addEventListener('click', closeDisclaimer);
  $('disclaimer-sheet-overlay').addEventListener('click', (e) => {
    if (e.target === $('disclaimer-sheet-overlay')) closeDisclaimer();
  });
  $('btn-toggle-demo').addEventListener('click', () => {
    if (uiState.isDemo) {
      triggerBleConnect();
    } else {
      ble.disconnect();
      uiState.isDemo = true;
      renderAll();
      renderUsage();
      showToast(t().toastDemoEntered);
    }
  });
  $('btn-reset-usage').addEventListener('click', () => {
    saveRealUsageMap({});
    renderUsage();
    showToast(t().toastUsageReset);
  });

  // Real BLE Client Events
  ble.addEventListener('statechange', (e) => {
    if (e.detail.error) showBanner(e.detail.error);
    renderAll();
  });
  ble.addEventListener('stickinserted', () => {
    triggerStickInsertionFX();
    showToast(t().toastStickIn);
  });
  ble.addEventListener('sessioncomplete', () => {
    incrementTodayUsage();
    showToast(t().toastSessionLogged);
  });
}

/* ==================== Bootstrap ==================== */
function init() {
  document.documentElement.lang = HTML_LANG[uiState.lang];
  applyTheme(uiState.theme);
  applyStaticTranslations();
  renderModeTiles();
  renderColorSwatches();
  renderUsage();
  wireEvents();
  renderAll();

  // Always show animated pairing onboarding on first visit
  if (!localStorage.getItem(STORAGE_KEYS.onboarded)) {
    openOnboarding();
  } else {
    $('onboarding-overlay').classList.add('is-hidden');
  }
}

init();
