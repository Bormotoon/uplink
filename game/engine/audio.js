/*
 * engine/audio.js — Web Audio SFX синтезатор (100% оффлайн, 0 внешних файлов)
 * Звуки: POST-писки (1×880 Гц, 3×440 Гц), школьный звонок, шаги родителей,
 * искра/КЗ, модем/подключение, успех, ошибка, клик.
 */
(function (root) {
  'use strict';

  let audioCtx = null;
  let muted = false;

  function ensureCtx() {
    if (muted) return null;
    try {
      if (!audioCtx) {
        const Ctx = root.AudioContext || root.webkitAudioContext;
        if (!Ctx) return null;
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (_) {
      return null;
    }
  }

  function beep(freq, dur, type, vol, delayMs) {
    const run = () => {
      const ctx = ensureCtx();
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(vol || 0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch (_) {}
    };
    if (delayMs && delayMs > 0) setTimeout(run, delayMs);
    else run();
  }

  const UplinkAudio = {
    setMuted(v) { muted = !!v; },
    isMuted() { return muted; },
    beep,

    // POST: 1 короткий писк (880 Гц) — система ОК
    postOk() {
      beep(880, 0.14, 'square', 0.05, 0);
    },

    // POST: 3 коротких писка (440 Гц) — ошибка RAM
    postRamError() {
      beep(440, 0.13, 'square', 0.06, 0);
      beep(440, 0.13, 'square', 0.06, 210);
      beep(440, 0.13, 'square', 0.06, 420);
    },

    // Искра / перегрузка БП
    spark() {
      beep(120, 0.18, 'sawtooth', 0.09, 0);
      beep(75, 0.28, 'sawtooth', 0.08, 90);
    },

    // Школьный звонок
    schoolBell() {
      beep(880, 0.18, 'triangle', 0.06, 0);
      beep(1174, 0.24, 'triangle', 0.06, 160);
      beep(1318, 0.38, 'triangle', 0.05, 340);
    },

    // Шаги родителей в коридоре (ночной стелс)
    footsteps() {
      beep(140, 0.08, 'triangle', 0.07, 0);
      beep(125, 0.08, 'triangle', 0.07, 260);
      beep(145, 0.09, 'triangle', 0.08, 520);
      beep(620, 0.12, 'sawtooth', 0.05, 760);
    },

    // Модем / подключение Uplink
    connect() {
      beep(520, 0.07, 'square', 0.03, 0);
      beep(780, 0.09, 'square', 0.03, 85);
      beep(1040, 0.14, 'sine', 0.04, 180);
    },

    // Успех
    success() {
      beep(523, 0.09, 'sine', 0.05, 0);
      beep(659, 0.09, 'sine', 0.05, 95);
      beep(1046, 0.24, 'sine', 0.06, 190);
    },

    // Ошибка / предупреждение
    error() {
      beep(190, 0.18, 'sawtooth', 0.05, 0);
    },

    // Тихий клик интерфейса
    click() {
      beep(680, 0.03, 'sine', 0.02, 0);
    }
  };

  root.UplinkAudio = UplinkAudio;
})(typeof window !== 'undefined' ? window : globalThis);
