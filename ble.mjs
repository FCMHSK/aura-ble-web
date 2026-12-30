/**
 * Web Bluetooth client for Ploom AURA (Chrome, Edge, Android, and iOS Bluefy).
 */
import {
  FOUR_MODES,
  buildProfileFrames,
  encodeFrame,
  findModeBySlot,
} from './heating.mjs';

const SERVICE_UUID = '53654010-a391-4a65-83fa-bc58084aca28';
const WRITE_UUID = '53654011-a391-4a65-83fa-bc58084aca28';
const INDICATE_UUID = '53654012-a391-4a65-83fa-bc58084aca28';
const BATTERY_SERVICE = 0x180f;
const INFO_SERVICE = 0x180a;
const BLUEFY_SERVICES = [
  SERVICE_UUID,
  '0000180f-0000-1000-8000-00805f9b34fb',
  '0000180a-0000-1000-8000-00805f9b34fb',
];

const INFO_CHARS = {
  model: 0x2a24,
  manufacturer: 0x2a29,
  firmware: 0x2a26,
  software: 0x2a28,
};

const UTF8 = new TextDecoder('utf-8');

function readU16LE(bytes, offset = 0) {
  if (!bytes || bytes.length < offset + 2) return null;
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function parseFrames(dataView) {
  const bytes = new Uint8Array(dataView.buffer, dataView.byteOffset, dataView.byteLength);
  const frames = [];
  let i = 0;
  while (i < bytes.length) {
    const len = bytes[i];
    if (len < 1 || i + 1 + len > bytes.length) break;
    const opcode = bytes[i + 1];
    const payload = bytes.slice(i + 2, i + 1 + len);
    frames.push({ opcode, payload });
    i += 1 + len;
  }
  return frames;
}

function statusFromByte(byte) {
  if (byte === undefined || byte === null) return null;
  if (byte === 0 || byte === 0x40) return 0;
  // Highest significant status bit per protocol spec
  for (const bit of [0x20, 0x10, 0x08, 0x04, 0x02, 0x01]) {
    if (byte & bit) return bit;
  }
  return 0;
}

function cableConnectedFromAdc(payload) {
  if (!payload || payload.length < 3) return null;
  if (payload.every((b) => b === 0)) return null;
  const val = readU16LE(payload, 1);
  if (val === null) return null;
  return val > 100;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, ms, message = '蓝牙响应超时，请靠近设备重试。') {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

export class PloomBleClient extends EventTarget {
  #device = null;
  #server = null;
  #tx = null;
  #rx = null;
  #queue = Promise.resolve();
  #pendingReply = null;
  #observedHeatingUse = false;
  #lastStatus = null;
  #onValueBound = null;
  #onDisconnectBound = null;

  #state = Object.freeze({
    link: 'idle', // 'idle' | 'connecting' | 'ready' | 'error'
    deviceName: null,
    battery: null,
    batteryHealth: null,
    charging: false,
    lidOpen: false,
    stickInserted: false,
    heatingPhase: 'idle', // 'idle' | 'open' | 'stick' | 'preheat' | 'heating' | 'charging' | 'alert'
    deviceStatus: 0,
    activeModeId: 'balanced',
    activeSlot: 0,
    vibrating: false,
    writingProfile: false,
    writeProgress: 0,
    firmware: null,
    model: null,
    error: null,
  });

  get state() {
    return this.#state;
  }

  get isSupported() {
    return Boolean(globalThis.isSecureContext && navigator.bluetooth?.requestDevice);
  }

  get isBluefy() {
    return /Bluefy/i.test(navigator.userAgent ?? '');
  }

  #publish(patch) {
    const prev = this.#state;
    const next = Object.freeze({ ...prev, ...patch });
    this.#state = next;
    this.dispatchEvent(new CustomEvent('statechange', { detail: next }));

    if (!prev.stickInserted && next.stickInserted) {
      this.dispatchEvent(new CustomEvent('stickinserted', { detail: next }));
    }
  }

  #enqueue(task) {
    const run = this.#queue.then(task, task);
    this.#queue = run.catch(() => {});
    return run;
  }

  async connect() {
    if (!this.isSupported) {
      const msg = '当前浏览器不支持 Web Bluetooth。请在 iOS 上使用 Bluefy，或在电脑上使用 Chrome / Edge 打开。';
      this.#publish({ link: 'error', error: msg });
      throw new Error(msg);
    }

    this.#publish({ link: 'connecting', error: null });

    try {
      let device;
      if (this.isBluefy) {
        device = await withTimeout(
          navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: BLUEFY_SERVICES,
          }),
          25_000,
          'Bluefy 未返回设备选择，请检查系统蓝牙及 Bluefy 权限后重试。'
        );
      } else {
        device = await navigator.bluetooth.requestDevice({
          filters: [
            { services: [SERVICE_UUID] },
            { namePrefix: 'Ploom' },
            { namePrefix: 'PLOOM' },
          ],
          optionalServices: [SERVICE_UUID, BATTERY_SERVICE, INFO_SERVICE],
        });
      }

      await this.#attachDevice(device);
      return true;
    } catch (err) {
      if (err?.name === 'NotFoundError') {
        this.#publish({ link: 'idle', error: null });
        return false;
      }
      const message = err?.message || '连接失败，请确认设备处于慢闪蓝灯配对状态。';
      this.#publish({ link: 'error', error: message });
      throw err;
    }
  }

  async #attachDevice(device) {
    this.disconnect();
    this.#device = device;
    this.#onDisconnectBound = () => this.#handleDisconnect();
    device.addEventListener('gattserverdisconnected', this.#onDisconnectBound);

    const server = await withTimeout(device.gatt.connect(), 12_000, '连接设备 GATT 超时。');
    this.#server = server;

    const service = await server.getPrimaryService(SERVICE_UUID);
    this.#tx = await service.getCharacteristic(WRITE_UUID);
    this.#rx = await service.getCharacteristic(INDICATE_UUID);

    this.#onValueBound = (e) => this.#onNotification(e.target.value);
    this.#rx.addEventListener('characteristicvaluechanged', this.#onValueBound);
    await this.#rx.startNotifications();

    // Wake handshake
    await this.#writeFrame(encodeFrame(0xe3, [0]));

    this.#publish({
      link: 'ready',
      deviceName: device.name || 'Ploom AURA',
      error: null,
    });

    // Initial telemetry refresh
    await this.refresh();
  }

  disconnect() {
    if (this.#rx && this.#onValueBound) {
      try {
        this.#rx.removeEventListener('characteristicvaluechanged', this.#onValueBound);
      } catch {}
    }
    if (this.#device && this.#onDisconnectBound) {
      try {
        this.#device.removeEventListener('gattserverdisconnected', this.#onDisconnectBound);
      } catch {}
    }
    if (this.#device?.gatt?.connected) {
      try {
        this.#device.gatt.disconnect();
      } catch {}
    }
    this.#device = null;
    this.#server = null;
    this.#tx = null;
    this.#rx = null;
    this.#pendingReply = null;
    this.#observedHeatingUse = false;
    this.#lastStatus = null;
    this.#publish({
      link: 'idle',
      vibrating: false,
      writingProfile: false,
      writeProgress: 0,
    });
  }

  #handleDisconnect() {
    this.#server = null;
    this.#tx = null;
    this.#rx = null;
    this.#pendingReply = null;
    this.#publish({
      link: 'idle',
      vibrating: false,
      writingProfile: false,
      error: '蓝牙连接已断开',
    });
  }

  async #writeFrame(bytes) {
    if (!this.#tx) throw new Error('设备未连接');
    if (typeof this.#tx.writeValueWithResponse === 'function') {
      await this.#tx.writeValueWithResponse(bytes);
    } else {
      await this.#tx.writeValue(bytes);
    }
  }

  async #query(opcode, payload, expectOpcode, matcher = () => true, timeoutMs = 2_800) {
    return this.#enqueue(async () => {
      let resolveReply;
      let rejectReply;
      const promise = new Promise((res, rej) => {
        resolveReply = res;
        rejectReply = rej;
      });
      const pending = {
        expectOpcode,
        matcher,
        resolve: resolveReply,
        reject: rejectReply,
      };
      this.#pendingReply = pending;
      try {
        await this.#writeFrame(encodeFrame(opcode, payload));
        return await withTimeout(promise, timeoutMs, '设备响应超时');
      } catch {
        return null;
      } finally {
        if (this.#pendingReply === pending) this.#pendingReply = null;
      }
    });
  }

  async refresh() {
    if (this.#state.link !== 'ready' || !this.#server) return;

    // 1. Standard Battery Service
    try {
      const battSvc = await this.#server.getPrimaryService(BATTERY_SERVICE);
      const battChar = await battSvc.getCharacteristic(0x2a19);
      const val = await battChar.readValue();
      const pct = val.getUint8(0);
      if (pct <= 100) this.#publish({ battery: pct });
    } catch {}

    // 2. Standard Device Info Service
    try {
      const infoSvc = await this.#server.getPrimaryService(INFO_SERVICE);
      const updates = {};
      for (const [key, uuid] of Object.entries(INFO_CHARS)) {
        try {
          const ch = await infoSvc.getCharacteristic(uuid);
          const v = await ch.readValue();
          const str = UTF8.decode(v).replace(/\0+$/, '').trim();
          if (str) updates[key] = str;
        } catch {}
      }
      if (Object.keys(updates).length) this.#publish(updates);
    } catch {}

    // 3. Active Heating Mode (0xA2 -> 0x3D, then 0xA3 -> 0x3E)
    await this.readActiveMode();

    // 4. Charging cable ADC fallback (0xF1 -> 0xF2)
    try {
      const adc = await this.#query(0xf1, [7], 0xf2, () => true, 900);
      const plugged = cableConnectedFromAdc(adc);
      if (plugged !== null) {
        this.#publish({
          charging: plugged,
          ...(plugged && this.#state.heatingPhase === 'idle' ? { heatingPhase: 'charging' } : {}),
        });
      }
    } catch {}
  }

  async readActiveMode() {
    if (this.#state.link !== 'ready') return null;
    const source = await this.#query(
      0xa2,
      [0],
      0x3d,
      (p) => p.length > 0 && (p[0] === 0 || p[0] === 1),
      2_500
    );
    if (!source) return null;
    if (source[0] === 0) {
      this.#publish({ activeModeId: 'balanced', activeSlot: 0 });
      return { id: 'balanced', slot: 0 };
    }
    const slotResp = await this.#query(0xa3, [0], 0x3e, (p) => p.length >= 2, 2_500);
    const slot = slotResp?.[1] ?? 1;
    const matched = findModeBySlot(slot);
    const id = matched ? matched.id : 'balanced';
    this.#publish({ activeModeId: id, activeSlot: slot });
    return { id, slot };
  }

  async toggleFindDevice() {
    if (this.#state.link !== 'ready') return false;
    const next = !this.#state.vibrating;
    const resp = await this.#query(
      0x79,
      [next ? 1 : 0],
      0x7a,
      (p) => p.length > 0,
      3_000
    );
    if (resp) {
      this.#publish({ vibrating: resp[0] === 0 });
      return true;
    }
    return false;
  }

  async #readCalibration() {
    return this.#enqueue(async () => {
      let bytes = [];
      let expectedOp = 0x44;
      let resolveCal;
      const promise = new Promise((res) => {
        resolveCal = res;
      });
      const pending = {
        expectOpcode: null,
        matcher: (opcode, payload) => {
          if (opcode < 0x44 || opcode > 0x46) return false;
          if (opcode === 0x44) {
            bytes = [];
            expectedOp = 0x44;
          }
          if (opcode !== expectedOp) return false;
          bytes.push(...payload);
          expectedOp++;
          if (opcode === 0x46 && bytes.length === 40) {
            const cal = Array.from({ length: 20 }, (_, i) => readU16LE(bytes, i * 2));
            resolveCal(cal);
            return true;
          }
          return false;
        },
        resolve: () => {},
        reject: () => {},
      };
      this.#pendingReply = pending;
      try {
        await this.#writeFrame(encodeFrame(0xa5, [0]));
        return await withTimeout(promise, 4_000, '读取设备标定数据超时');
      } catch {
        return null;
      } finally {
        if (this.#pendingReply === pending) this.#pendingReply = null;
      }
    });
  }

  async writeProfile(profile) {
    if (this.#state.link !== 'ready') throw new Error('设备未连接');
    if (this.#state.heatingPhase === 'preheat' || this.#state.heatingPhase === 'heating') {
      throw new Error('设备正在加热中，请等待结束后再切换模式。');
    }
    if (this.#state.charging) {
      throw new Error('请先拔掉充电线再写入加热模式。');
    }

    this.#publish({ writingProfile: true, writeProgress: 5, error: null });

    try {
      let frames;
      if (profile.slot === 0) {
        frames = buildProfileFrames(profile, null);
      } else {
        const calibration = await this.#readCalibration();
        if (!calibration) throw new Error('无法读取 AURA 标定表，请重试。');
        frames = buildProfileFrames(profile, calibration);
        if (!frames) throw new Error('当前设备标定参数不支持自定义曲线写入。');
      }

      const total = frames.length;
      for (let i = 0; i < total - 1; i++) {
        await this.#enqueue(() => this.#writeFrame(frames[i]));
        this.#publish({ writeProgress: Math.round(((i + 1) / total) * 90) });
        await sleep(60);
      }

      // Final commit frame (0xA4) and wait for 0x3F ack
      const commitFrame = frames[total - 1];
      const ack = await this.#query(
        commitFrame[1],
        Array.from(commitFrame.slice(2)),
        0x3f,
        (p) => p.length > 0,
        5_000
      );

      if (!ack || ack[0] !== 0) {
        throw new Error('设备拒绝了本次模式切换，请确认设备待机且未充电。');
      }

      this.#publish({ writeProgress: 100 });
      await this.readActiveMode();
      if (profile.id === 'custom') {
        this.#publish({ activeModeId: 'custom', activeSlot: profile.slot });
      }
      return true;
    } finally {
      this.#publish({ writingProfile: false, writeProgress: 0 });
    }
  }

  #onNotification(dataView) {
    for (const { opcode, payload } of parseFrames(dataView)) {
      const pending = this.#pendingReply;
      if (pending) {
        if (pending.expectOpcode === null) {
          if (pending.matcher(opcode, payload)) {
            this.#pendingReply = null;
          }
        } else if (opcode === pending.expectOpcode && pending.matcher(payload)) {
          this.#pendingReply = null;
          pending.resolve(payload.slice());
        }
      }
      this.#applyTelemetry(opcode, payload);
    }
  }

  #applyTelemetry(opcode, payload) {
    switch (opcode) {
      case 0x30: {
        if (payload.length < 5) break;
        const flags = payload[4];
        if (flags & 0x20) {
          this.#publish({
            deviceStatus: 4,
            lidOpen: true,
            stickInserted: true,
            heatingPhase: 'heating',
          });
        } else if (flags & 0x40) {
          this.#publish({
            deviceStatus: 2,
            lidOpen: true,
            stickInserted: true,
            heatingPhase: 'preheat',
          });
        } else if (flags & 0x10) {
          this.#publish({ charging: true, heatingPhase: 'charging' });
        }
        break;
      }
      case 0x31: {
        if (!payload.length) break;
        const st = statusFromByte(payload[0]);
        const prev = this.#lastStatus;
        this.#lastStatus = st;
        if (st === 4 && prev !== 4) {
          this.#observedHeatingUse = true;
        }
        if (st === 1) {
          // Auto-start triggered: cover opened & stick inserted!
          this.#publish({
            deviceStatus: 1,
            lidOpen: true,
            stickInserted: true,
            heatingPhase: 'stick',
          });
        } else if (st === 2) {
          this.#publish({
            deviceStatus: 2,
            lidOpen: true,
            stickInserted: true,
            heatingPhase: 'preheat',
          });
        } else if (st === 4) {
          this.#publish({
            deviceStatus: 4,
            lidOpen: true,
            stickInserted: true,
            heatingPhase: 'heating',
          });
        } else if (st === 8) {
          this.#publish({
            deviceStatus: 8,
            charging: true,
            lidOpen: false,
            stickInserted: false,
            heatingPhase: 'charging',
          });
        } else if (st === 0x10 || st === 0x20) {
          this.#publish({ deviceStatus: st, heatingPhase: 'alert' });
        } else if (st === 0) {
          this.#publish({
            deviceStatus: 0,
            lidOpen: false,
            stickInserted: false,
            heatingPhase: this.#state.charging ? 'charging' : 'idle',
          });
          if (this.#observedHeatingUse) {
            this.#observedHeatingUse = false;
            this.dispatchEvent(new CustomEvent('sessioncomplete', { detail: { date: new Date() } }));
          }
        }
        break;
      }
      case 0x33: {
        if (payload.length && payload[0] <= 100) {
          this.#publish({ batteryHealth: payload[0] });
        }
        break;
      }
      case 0x34: {
        if (payload.length >= 2 && payload[1] <= 7) {
          const plugged = payload[1] < 7;
          this.#publish({
            charging: plugged,
            ...(plugged && this.#state.heatingPhase === 'idle' ? { heatingPhase: 'charging' } : {}),
            ...(!plugged && this.#state.heatingPhase === 'charging' ? { heatingPhase: 'idle' } : {}),
          });
        }
        break;
      }
      case 0x3c: {
        const pct = readU16LE(payload, 0);
        if (pct !== null && pct <= 100) this.#publish({ battery: pct });
        break;
      }
      case 0x7a: {
        if (payload.length) this.#publish({ vibrating: payload[0] === 0 });
        break;
      }
      case 0xf0: {
        this.#publish({ lidOpen: true, stickInserted: true, heatingPhase: 'heating' });
        break;
      }
    }
  }
}

export { FOUR_MODES };
