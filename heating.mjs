/**
 * Ploom AURA heating profile presets, calibration math, and 38-frame BLE encoder.
 * Protocol reference: ploom-rs (MIT/Apache-2.0) & myploom-lite protocol notes.
 */

export const CUSTOM_LIMITS = Object.freeze({
  temperature: Object.freeze({ min: 240, max: 320 }),
  duration: Object.freeze({ min: 30, max: 255 }),
});

const NO_SLOPE = 1_000;
const DELICATE_VOLTS = [3390, 3435, 3520, 4775, 4730, 4593];
const DELICATE_THRESHOLDS = [3340, 3315, 3300];

function makePreset(id, slot, name, subtitle, tempRange, accent, d, volts, thresholds, d4, d5, steps) {
  return Object.freeze({
    id,
    slot,
    name,
    subtitle,
    tempRange,
    accent,
    d,
    d4,
    d5,
    volts: Object.freeze(volts),
    thresholds: Object.freeze(thresholds),
    steps: Object.freeze(
      steps.map(([duration, temperature, gradient = NO_SLOPE]) =>
        Object.freeze({ duration, temperature, gradient })
      )
    ),
  });
}

export const BALANCED_PROFILE = Object.freeze({
  id: 'balanced',
  slot: 0,
  name: '均衡',
  subtitle: '出厂默认曲线',
  tempRange: '标准温控',
  accent: 'blue',
  // Approximate display curve for chart preview (factory curve uses 0xA4 0x00)
  previewSteps: Object.freeze([
    { duration: 25, temperature: 310 },
    { duration: 215, temperature: 260 },
    { duration: 60, temperature: 250 },
  ]),
  steps: Object.freeze([]),
});

export const DELICATE_PROFILE = makePreset(
  'delicate',
  1,
  '柔和',
  '顺滑细腻 · 更持久',
  '240–300 °C',
  'teal',
  19,
  DELICATE_VOLTS,
  DELICATE_THRESHOLDS,
  24,
  20_000,
  [
    [60, 300],
    [19, 300],
    [15, 300, -0.013],
    [15, -220],
    [9, 221],
    [231, 240, 0.009],
    [75, 250, 0.009],
    [15, 0, 0.025],
  ]
);

export const INTENSE_PROFILE = makePreset(
  'intense',
  2,
  '浓烈',
  '强劲浓郁 · 高温爆发',
  '275–320 °C',
  'orange',
  23,
  [3425, 3470, 3555, 4810, 4765, 4628],
  [3375, 3350, 3335],
  29,
  23_100,
  [
    [60, 320],
    [23, 320],
    [20, 320, -0.01],
    [11, -255],
    [6, 256],
    [143, 275, 0.009],
  ]
);

export const ECO_PROFILE = makePreset(
  'battery',
  3,
  '省电',
  '轻量节能 · 延长续航',
  '240–320 °C',
  'green',
  18,
  DELICATE_VOLTS,
  DELICATE_THRESHOLDS,
  24,
  22_100,
  [
    [60, 320],
    [18, 320],
    [20, 320, -0.012],
    [14, -245],
    [7, 245],
    [4, 245, 0.01],
    [110, 240, 0.009],
    [25, 255, 0.009],
  ]
);

/** The 4 primary heating modes shown on the Home screen */
export const FOUR_MODES = Object.freeze([
  BALANCED_PROFILE,
  DELICATE_PROFILE,
  INTENSE_PROFILE,
  ECO_PROFILE,
]);

export function findModeById(id) {
  return FOUR_MODES.find((m) => m.id === id) ?? BALANCED_PROFILE;
}

export function findModeBySlot(slot) {
  return FOUR_MODES.find((m) => m.slot === slot) ?? null;
}

export function createCustomProfile(baseId, temperature, duration) {
  const base = [DELICATE_PROFILE, INTENSE_PROFILE, ECO_PROFILE].find((p) => p.id === baseId);
  const inRange = (v, { min, max }) => Number.isInteger(v) && v >= min && v <= max;
  if (
    !base ||
    !inRange(temperature, CUSTOM_LIMITS.temperature) ||
    !inRange(duration, CUSTOM_LIMITS.duration)
  ) {
    return null;
  }
  const holdIdx = base.steps.reduce((longest, step, idx) => {
    if (
      step.temperature > 0 &&
      step.duration >= 30 &&
      (longest === -1 || step.duration > base.steps[longest].duration)
    ) {
      return idx;
    }
    return longest;
  }, -1);
  if (holdIdx === -1) return null;

  const steps = base.steps.slice();
  steps[holdIdx] = Object.freeze({ ...steps[holdIdx], temperature, duration });
  return Object.freeze({
    ...base,
    id: 'custom',
    baseId: base.id,
    name: '自定义曲线',
    subtitle: `基于${base.name} · ${temperature}°C / ${duration}s`,
    tempRange: `${temperature} °C`,
    steps: Object.freeze(steps),
  });
}

export function encodeFrame(opcode, payload = []) {
  return Uint8Array.of(payload.length + 1, opcode, ...payload);
}

function packInts(values, byteCount = 2) {
  const bytes = new Uint8Array(values.length * byteCount);
  const view = new DataView(bytes.buffer);
  values.forEach((value, idx) => {
    const offset = idx * byteCount;
    if (byteCount === 2) view.setUint16(offset, value, true);
    else view.setInt32(offset, value, true);
  });
  return bytes;
}

function tempToResistance(temperature, calibration) {
  if (temperature === 0) return 0;
  const target = Math.abs(temperature);
  const fixedMap = { 245: 3, 250: 2, 275: 1, 320: 14 };
  const fixedIdx = fixedMap[target];
  if (fixedIdx !== undefined) {
    return Math.sign(temperature) * calibration[fixedIdx];
  }
  const slope =
    (calibration[11] * ((320 - target) / 75) + calibration[15] * ((target - 245) / 75)) / 1_000;
  const baseTemp = target === 300 ? 306 : target;
  const unrounded =
    calibration[3] + slope * (calibration[7] / calibration[8]) * (baseTemp - calibration[4] / 10);
  // Half-away-from-zero rounding required by device protocol
  const magnitude = Math.sign(unrounded) * Math.floor(Math.abs(unrounded) + 0.5);
  return Math.sign(temperature) * magnitude;
}

function leafletFor(master7) {
  if (master7 < 1122 || master7 > 1330) return null;
  const table = [
    [1294, 60],
    [1269, 62],
    [1245, 64],
    [1195, 65],
    [1171, 66],
    [1146, 68],
    [1122, 70],
  ];
  return table.find(([min]) => master7 >= min)?.[1] ?? null;
}

const EMPTY_STEP = { duration: 0, temperature: 0, gradient: 0 };

/**
 * Encodes a heating profile into the BLE frame transaction for Ploom AURA.
 * Balanced (slot 0) returns a single factory-restore frame [0xA4, 0x00].
 * Other profiles require the 20-word A5 calibration table and return 38 frames.
 */
export function buildProfileFrames(profile, calibration) {
  if (profile.slot === 0) {
    return [encodeFrame(0xa4, [0])];
  }
  if (!calibration || calibration.length !== 20 || !calibration[8]) return null;
  const leaflet = leafletFor(calibration[7]);
  if (leaflet === null) return null;

  const frames = [];
  for (let i = 0; i < 20; i++) {
    const { duration, temperature, gradient } = profile.steps[i] ?? EMPTY_STEP;
    const res = tempToResistance(temperature, calibration);
    if (temperature && (Math.sign(res) !== Math.sign(temperature) || Math.abs(res) > 0x7fff)) {
      return null;
    }
    frames.push(
      encodeFrame(0xa7 + i, [
        ...(i === 0 ? [1] : []),
        ...packInts([res]),
        duration,
        ...packInts([temperature]),
        ...packInts([Math.trunc(gradient * 1_000)], 4),
        0xff,
      ])
    );
  }

  const { slot, d, volts, thresholds, d4, d5 } = profile;
  return frames.concat([
    encodeFrame(0xbb, [slot, 0, 15, profile.steps.length, d, 0, ...packInts([2215, 2176])]),
    encodeFrame(0xbc, packInts([100, 10, 10], 4)),
    encodeFrame(0xbd, packInts([100, 10], 4)),
    encodeFrame(0xbe, packInts([0, 0, 0, 150, 140, 117])),
    encodeFrame(0xc7, packInts(volts)),
    encodeFrame(0xc8, packInts([64, 65, 68, 64, 65, 68])),
    encodeFrame(0xc9, packInts([...thresholds, ...thresholds, 70, 75, 85])),
    encodeFrame(0xd4, new Uint8Array(10).fill(d4)),
    encodeFrame(0xd5, packInts(Array(5).fill(d5))),
    encodeFrame(0xd6, packInts(Array(5).fill(d5))),
    encodeFrame(0xd7, new Uint8Array(10)),
    encodeFrame(0xd8, new Uint8Array(10)),
    encodeFrame(0xfb, [0]),
    encodeFrame(0xcb, [1, 92, 3, 80, 55, 8, 8, 70, leaflet, 165, 13, 219, 26, 60, 100, 0, 10]),
    encodeFrame(0xcc, [1, 20, 5, 100, 0, 0, 10, 238, 2, 144, 31, 238, 2, 144, 31, 0, 0]),
    encodeFrame(0xcd, [1, 232, 3, 0, 0, 45, 7, 232, 3, 25, 1, 223, 0, 222, 3]),
    encodeFrame(0xce, [1, 160, 15, 208, 7, 62, 168, 11]),
    encodeFrame(0xa4, [1]),
  ]);
}

/**
 * Helper to extract chartable points (time in seconds, temperature in °C) for preview.
 */
export function getChartSeries(profile) {
  const sourceSteps = profile.slot === 0 ? profile.previewSteps : profile.steps;
  const points = [];
  let elapsed = 0;
  let peak = 0;
  for (const step of sourceSteps) {
    if (!step.duration) continue;
    const temp = Math.abs(step.temperature);
    if (temp > 0) {
      if (temp > peak) peak = temp;
      points.push({ t: elapsed, temp, cooling: step.temperature < 0 });
      elapsed += step.duration;
      points.push({ t: elapsed, temp, cooling: step.temperature < 0 });
    } else {
      elapsed += step.duration;
    }
  }
  return { points, totalSeconds: elapsed, peakTemp: peak || 310 };
}
