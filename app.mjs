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

const STORAGE_KEYS = {
  onboarded: 'ploom.apple.onboarded.v1',
  color: 'ploom.apple.color.v1',
  theme: 'ploom.apple.theme.v1',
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

/* ==================== Usage Storage Helpers ==================== */
function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLast7Days() {
  const labels = ['日', '一', '二', '三', '四', '五', '六'];
  const days = [];
  const now = new Date();
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(now);
    dt.setDate(now.getDate() - offset);
    days.push({
      key: dateKey(dt),
      label: offset === 0 ? '今天' : `周${labels[dt.getDay()]}`,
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

  $('selected-color-label').textContent = `当前：${finish.name}`;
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
        <span class="swatch-name">${c.name}</span>
      </button>
    `
  ).join('');

  grid.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyShellFinish(btn.dataset.colorId);
      const finish = SHELL_FINISHES.find((c) => c.id === btn.dataset.colorId);
      showToast(`已切换机身颜色：${finish.name}`);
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
    $('heat-progress-title').textContent = isPreheating ? '正在急速预热' : '恒温加热 · 可抽吸';
    $('heat-progress-pct').textContent = isPreheating ? `预热 ${pct}%` : `剩余 ${pct}%`;

    const ringCirc = 2 * Math.PI * 54; // ~339.29
    const ringEl = $('heat-ring-fill');
    if (ringEl) {
      ringEl.style.strokeDasharray = `${ringCirc}`;
      ringEl.style.strokeDashoffset = `${ringCirc * (1 - pct / 100)}`;
    }

    if (uiState.isDemo && uiState.demoSim.phase === 'heating') {
      $('hero-phase-label').textContent = isPreheating ? '预热中' : '加热中 · 可抽吸';
    }

    if (uiState.heatElapsedSec >= totalSession) {
      stopHeatingTimer();
      if (uiState.isDemo) {
        setDemoPhase('open');
        showToast('本次加热已完成');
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

  // 1. Top Nav Connection Pill
  const pill = $('nav-conn-pill');
  const navText = $('nav-conn-text');
  const connectBtnText = $('btn-nav-connect-text');

  if (uiState.isDemo) {
    pill.dataset.state = 'demo';
    navText.textContent = '演示模式';
    connectBtnText.textContent = '连接真机';
  } else if (snap.link === 'ready') {
    pill.dataset.state = 'ready';
    navText.textContent = '已连接';
    connectBtnText.textContent = '断开连接';
  } else if (snap.link === 'connecting') {
    pill.dataset.state = 'connecting';
    navText.textContent = '连接中…';
    connectBtnText.textContent = '连接中…';
  } else {
    pill.dataset.state = 'idle';
    navText.textContent = '未连接';
    connectBtnText.textContent = '连接设备';
  }

  // 2. Hero Device Visual & Phase
  const hero = $('hero-card');
  const stage = $('device-stage');
  hero.dataset.phase = snap.phase;
  stage.dataset.phase = snap.phase;
  stage.dataset.lid = snap.lidOpen ? 'open' : 'closed';
  stage.dataset.stick = snap.stickInserted ? 'inserted' : 'none';

  const phaseTextMap = {
    idle: '合盖待机',
    open: '已开盖 · 等待插入烟弹',
    stick: '烟弹已插入 · 准备加热',
    preheat: '预热中',
    heating: '加热中 · 可抽吸',
    charging: '充电中',
    alert: '设备温度或状态异常',
  };
  $('hero-phase-label').textContent = phaseTextMap[snap.phase] || '合盖待机';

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
    ? '正在充电'
    : snap.battery === null
      ? '等待连接'
      : pct >= 50
        ? '电量充足'
        : pct >= 20
          ? '电量适中'
          : '电量偏低';
  $('battery-health-text').textContent =
    snap.battery === null ? '连接后实时读取' : `约可抽 ${Math.max(1, Math.round(pct / 5))} 支`;

  const findBtn = $('btn-find-device');
  findBtn.textContent = snap.vibrating ? '停止震动' : '震动找机';
  findBtn.classList.toggle('is-active', snap.vibrating);

  // 5. 4 Heating Modes Grid & Write Progress
  $('write-progress-wrap').classList.toggle('is-hidden', !snap.writingProfile);
  if (snap.writingProfile) {
    $('write-progress-pct').textContent = `${snap.writeProgress}%`;
    $('write-progress-fill').style.width = `${snap.writeProgress}%`;
  }

  const activeProfile =
    snap.activeModeId === 'custom'
      ? { name: '自定义曲线', subtitle: `${uiState.customTemp}°C · ${uiState.customDuration}秒` }
      : findModeById(snap.activeModeId);
  $('mode-active-desc').textContent = `当前生效：${activeProfile.name}（${activeProfile.subtitle}）`;
  const modeChip = $('hero-mode-chip');
  if (modeChip) modeChip.textContent = `${activeProfile.name}模式`;

  document.querySelectorAll('.mode-tile').forEach((tile) => {
    const selected = tile.dataset.modeId === snap.activeModeId;
    tile.classList.toggle('is-selected', selected);
    tile.setAttribute('aria-checked', String(selected));
  });

  // 6. Settings Info
  $('toggle-demo-label').textContent = uiState.isDemo ? '退出并连接真实蓝牙设备' : '切换到演示模式';
  $('info-browser-mode').textContent = ble.isBluefy
    ? 'iOS Bluefy Web Bluetooth'
    : ble.isSupported
      ? 'Web Bluetooth 已支持'
      : '当前浏览器不支持蓝牙';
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
        <span class="mode-name">${m.name}</span>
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
  if (uiState.isDemo) {
    uiState.demoSim.activeModeId = profile.id;
    renderAll();
    showToast(`已切换为「${profile.name}」模式`);
    return;
  }

  if (ble.state.link !== 'ready') {
    showToast('请先连接 Ploom AURA 设备');
    return;
  }

  try {
    showToast(`正在写入「${profile.name}」模式…`);
    await ble.writeProfile(profile);
    showToast(`「${profile.name}」模式已生效`);
  } catch (err) {
    showBanner(err.message || '写入加热模式失败');
  }
}

/* ==================== 7-Day Usage Charts ==================== */
function renderUsage() {
  const series = getActiveUsageSeries();
  const total = series.reduce((sum, d) => sum + d.count, 0);
  const avg = (total / 7).toFixed(1);
  const todayCount = series[series.length - 1]?.count ?? 0;
  const maxVal = Math.max(4, ...series.map((d) => d.count));

  $('usage-home-summary').textContent = `近 7 天共 ${total} 支 · 日均 ${avg} 支`;
  $('usage-today-badge').textContent = `今日 ${todayCount} 支`;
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
          <button type="button" class="${cls}" data-date="${d.key}" aria-label="${d.label} ${d.count} 支">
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
        $('stats-selected-day').textContent = `${hit.shortDate}（${hit.label}）：${hit.count} 支`;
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
          <strong class="list-val">${d.count} 支</strong>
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
  $('custom-dur-val').textContent = `${uiState.customDuration} 秒`;
  $('curve-caption').textContent = `峰值 ${peakTemp} °C · 配方总时长 ${totalSeconds} 秒`;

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

  // Ensure smooth choreographed animation into "heating" from ANY of the other 4 states
  if (nextPhase === 'heating' && prevPhase !== 'heating') {
    if (prevPhase === 'stick') {
      // Stick already seated -> cleanly slide device right & reveal left heating ring
      $('hd-aura-rig')?.classList.remove('is-seating');
      uiState.demoSim.phase = 'heating';
      startHeatingSimulation();
      renderAll();
      return;
    }

    if (prevPhase === 'open') {
      // Beat 1: Insert stick with ripple FX -> Beat 2: Slide right & ignite heating ring
      uiState.demoSim.phase = 'stick';
      renderAll();
      triggerStickInsertionFX();
      uiState.simSeqTimers.push(
        setTimeout(() => {
          $('hd-aura-rig')?.classList.remove('is-seating');
          uiState.demoSim.phase = 'heating';
          startHeatingSimulation();
          renderAll();
        }, 480)
      );
      return;
    }

    // From 'idle' or 'charging': Beat 1 Open lid -> Beat 2 Insert stick -> Beat 3 Slide right & heat
    uiState.demoSim.phase = 'open';
    renderAll();
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'stick';
        renderAll();
        triggerStickInsertionFX();
      }, 220)
    );
    uiState.simSeqTimers.push(
      setTimeout(() => {
        $('hd-aura-rig')?.classList.remove('is-seating');
        uiState.demoSim.phase = 'heating';
        startHeatingSimulation();
        renderAll();
      }, 720)
    );
    return;
  }

  // Smoothly open lid first if jumping directly from idle/charging to stick
  if (nextPhase === 'stick' && (prevPhase === 'idle' || prevPhase === 'charging')) {
    uiState.demoSim.phase = 'open';
    renderAll();
    uiState.simSeqTimers.push(
      setTimeout(() => {
        uiState.demoSim.phase = 'stick';
        renderAll();
        triggerStickInsertionFX();
        showToast('检测到烟弹插入 · 准备加热');
      }, 200)
    );
    return;
  }

  uiState.demoSim.phase = nextPhase;

  if (nextPhase === 'stick' && prevPhase !== 'stick') {
    triggerStickInsertionFX();
    showToast('检测到烟弹插入 · 准备加热');
  } else if (nextPhase === 'open') {
    showToast('盒盖已滑开');
  } else if (nextPhase === 'charging') {
    showToast('已接入 USB-C 充电');
  }

  renderAll();
}

/* ==================== First-Launch Animated Onboarding ==================== */
function setOnboardingStep(index) {
  uiState.onboardingStep = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, index));
  const step = ONBOARDING_STEPS[uiState.onboardingStep];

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
      showToast('Ploom AURA 已连接');
    } else {
      // User cancelled picker — return gracefully
      renderAll();
    }
  } catch (err) {
    showBanner(err.message || '连接蓝牙失败，请确认使用 Bluefy 或 Chrome。');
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
  $('btn-open-guide').addEventListener('click', openOnboarding);
  $('btn-nav-connect').addEventListener('click', () => {
    if (!uiState.isDemo && ble.state.link === 'ready') {
      ble.disconnect();
      showToast('已断开蓝牙连接');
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
      showToast(uiState.demoSim.vibrating ? '演示：设备正在震动闪灯' : '已停止震动');
      return;
    }
    if (ble.state.link !== 'ready') {
      showToast('请先连接 Ploom AURA');
      return;
    }
    await ble.toggleFindDevice();
  });

  // Onboarding Controls
  $('btn-ob-next').addEventListener('click', () => {
    if (uiState.onboardingStep < ONBOARDING_STEPS.length - 1) {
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
    showToast('已进入演示模式，可点击预览所有动画');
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
      showToast(`已应用自定义曲线（${uiState.customTemp}°C / ${uiState.customDuration}s）`);
      return;
    }
    if (ble.state.link !== 'ready') {
      showToast('请先连接 Ploom AURA 再写入曲线');
      return;
    }
    try {
      await ble.writeProfile(profile);
      showToast('自定义曲线已写入设备');
    } catch (err) {
      showBanner(err.message || '写入自定义曲线失败');
    }
  });

  // Settings Actions
  document.querySelectorAll('#theme-segment .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeVal));
  });
  $('btn-replay-onboarding').addEventListener('click', openOnboarding);
  $('btn-toggle-demo').addEventListener('click', () => {
    if (uiState.isDemo) {
      triggerBleConnect();
    } else {
      ble.disconnect();
      uiState.isDemo = true;
      renderAll();
      renderUsage();
      showToast('已切换回演示模式');
    }
  });
  $('btn-reset-usage').addEventListener('click', () => {
    saveRealUsageMap({});
    renderUsage();
    showToast('已清空本地使用记录');
  });

  // Real BLE Client Events
  ble.addEventListener('statechange', (e) => {
    if (e.detail.error) showBanner(e.detail.error);
    renderAll();
  });
  ble.addEventListener('stickinserted', () => {
    triggerStickInsertionFX();
    showToast('检测到烟弹插入');
  });
  ble.addEventListener('sessioncomplete', () => {
    incrementTodayUsage();
    showToast('已记录本次抽吸');
  });
}

/* ==================== Bootstrap ==================== */
function init() {
  applyTheme(uiState.theme);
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
