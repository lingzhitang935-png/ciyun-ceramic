import { CeramicAudioAdapter, MotifId } from '../types/ceramic';

/**
 * Full Web Audio API procedural sound synthesizer for 《瓷韵 · 一窑天青》.
 * Zero external audio files — every sound is physically synthesized in real time:
 *  - Potter's wheel wooden resonance + wet clay slip friction
 *  - Dry bisque brush bristle stroke & motif wooden stamp
 *  - Traditional wood-fired kiln draft, bellows whoosh, pine-log burst & ember crackles
 *  - Song-dynasty glaze cooling crackle pings ("冰裂开片声")
 *  - Resonant modal porcelain chime tuned to vessel radius & height ("击瓷听音")
 */
export function createDefaultAudioAdapter(): CeramicAudioAdapter {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;

  // Continuous wheel sound nodes
  let wheelNoiseGain: GainNode | null = null;
  let wheelFilter: BiquadFilterNode | null = null;
  let wheelOscGain: GainNode | null = null;
  let wheelOsc: OscillatorNode | null = null;

  // Continuous kiln roar nodes
  let kilnNoiseGain: GainNode | null = null;
  let kilnFilter: BiquadFilterNode | null = null;

  let muted = false;
  let lastBrushTime = 0;
  let lastClayTime = 0;
  let lastEmberPopTime = 0;
  let lastCrackleSoundTime = 0;

  const ensureContext = (): AudioContext | null => {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.65;
      masterGain.connect(ctx.destination);

      // Generate 2-second smooth pink-ish noise buffer shared by all ambient/friction synths
      const sampleRate = ctx.sampleRate;
      const len = sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, len, sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.018) * 1.4));
      }

      // 1. Wheel continuous loop
      const wheelSrc = ctx.createBufferSource();
      wheelSrc.buffer = noiseBuffer;
      wheelSrc.loop = true;
      wheelFilter = ctx.createBiquadFilter();
      wheelFilter.type = 'bandpass';
      wheelFilter.frequency.value = 260;
      wheelFilter.Q.value = 1.6;
      wheelNoiseGain = ctx.createGain();
      wheelNoiseGain.gain.value = 0;
      wheelSrc.connect(wheelFilter);
      wheelFilter.connect(wheelNoiseGain);
      wheelNoiseGain.connect(masterGain);
      wheelSrc.start();

      wheelOsc = ctx.createOscillator();
      wheelOsc.type = 'sine';
      wheelOsc.frequency.value = 68;
      wheelOscGain = ctx.createGain();
      wheelOscGain.gain.value = 0;
      wheelOsc.connect(wheelOscGain);
      wheelOscGain.connect(masterGain);
      wheelOsc.start();

      // 2. Kiln continuous draft roar loop
      const kilnSrc = ctx.createBufferSource();
      kilnSrc.buffer = noiseBuffer;
      kilnSrc.loop = true;
      kilnFilter = ctx.createBiquadFilter();
      kilnFilter.type = 'lowpass';
      kilnFilter.frequency.value = 180;
      kilnFilter.Q.value = 0.8;
      kilnNoiseGain = ctx.createGain();
      kilnNoiseGain.gain.value = 0;
      kilnSrc.connect(kilnFilter);
      kilnFilter.connect(kilnNoiseGain);
      kilnNoiseGain.connect(masterGain);
      kilnSrc.start();
    }

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  };

  // Unlock AudioContext cleanly on first user gesture anywhere on page
  const unlockOnGesture = () => {
    ensureContext();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlockOnGesture, { once: true, passive: true });
  }

  return {
    setWheelSpin(speed: number, isSculpting: boolean) {
      if (muted || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const normSpeed = Math.min(1, Math.abs(speed) / 4.2);

      if (wheelNoiseGain && wheelFilter && wheelOscGain && wheelOsc) {
        const targetNoise = isSculpting
          ? 0.055 + normSpeed * 0.075
          : normSpeed > 0.1
          ? 0.008 + normSpeed * 0.018
          : 0;
        const targetFreq = isSculpting ? 420 + normSpeed * 260 : 180 + normSpeed * 120;
        wheelNoiseGain.gain.setTargetAtTime(targetNoise, now, 0.08);
        wheelFilter.frequency.setTargetAtTime(targetFreq, now, 0.08);

        const targetHum = normSpeed > 0.1 ? 0.014 * normSpeed : 0;
        wheelOscGain.gain.setTargetAtTime(targetHum, now, 0.12);
        wheelOsc.frequency.setTargetAtTime(52 + normSpeed * 38, now, 0.12);
      }
    },

    onClayDeform(intensity: number, normalizedHeight: number) {
      const c = ensureContext();
      if (!c || !masterGain || !noiseBuffer) return;
      const now = c.currentTime;
      if (now - lastClayTime < 0.075) return;
      lastClayTime = now;

      const src = c.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = c.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 340 + normalizedHeight * 420;
      filt.Q.value = 2.4;

      const gain = c.createGain();
      const peak = Math.min(0.09, 0.025 + intensity * 0.06);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(masterGain);
      src.start(now, Math.random() * 1.2, 0.12);
    },

    onBrushStroke(intensity: number, wetness: number) {
      const c = ensureContext();
      if (!c || !masterGain || !noiseBuffer) return;
      const now = c.currentTime;
      if (now - lastBrushTime < 0.06) return;
      lastBrushTime = now;

      const src = c.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = c.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 1200 + (1 - wetness) * 1400;

      const gain = c.createGain();
      const peak = Math.min(0.055, 0.014 + intensity * 0.04);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(masterGain);
      src.start(now, Math.random() * 1.4, 0.1);
    },

    onMotifStamp(_motifId: MotifId) {
      const c = ensureContext();
      if (!c || !masterGain) return;
      const now = c.currentTime;

      // Soft warm wooden stamp resonance
      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(98, now + 0.12);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.17);
    },

    setKilnAmbience(temperature: number, isStoking: boolean) {
      if (muted || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const heatNorm = Math.max(0, Math.min(1, (temperature - 100) / 1180));

      if (kilnNoiseGain && kilnFilter) {
        const targetVol =
          heatNorm > 0.02
            ? 0.03 + heatNorm * 0.13 + (isStoking ? 0.07 : 0)
            : 0;
        const targetCutoff = 160 + heatNorm * 420 + (isStoking ? 240 : 0);
        kilnNoiseGain.gain.setTargetAtTime(targetVol, now, 0.14);
        kilnFilter.frequency.setTargetAtTime(targetCutoff, now, 0.14);
      }

      // Stochastic pine-wood crackle pops while kiln is hot
      if (
        heatNorm > 0.08 &&
        masterGain &&
        noiseBuffer &&
        now - lastEmberPopTime > 0.14 + Math.random() * 0.42
      ) {
        lastEmberPopTime = now;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 2600;
        bp.Q.value = 4.5;

        const g = ctx.createGain();
        const peak = (0.02 + Math.random() * 0.05) * (0.4 + heatNorm * 0.8);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(peak, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

        src.connect(bp);
        bp.connect(g);
        g.connect(masterGain);
        src.start(now, Math.random() * 1.5, 0.04);
      }
    },

    onPineLogBurst() {
      const c = ensureContext();
      if (!c || !masterGain || !noiseBuffer) return;
      const now = c.currentTime;

      // Woody thud + sudden flame whoosh
      const src = c.createBufferSource();
      src.buffer = noiseBuffer;
      const filt = c.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(220, now);
      filt.frequency.exponentialRampToValueAtTime(640, now + 0.16);
      filt.frequency.exponentialRampToValueAtTime(260, now + 0.55);
      filt.Q.value = 1.2;

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(masterGain);
      src.start(now, Math.random() * 1.0, 0.65);
    },

    onCracklePop(intensity: number) {
      const c = ensureContext();
      if (!c || !masterGain) return;
      const now = c.currentTime;
      if (now - lastCrackleSoundTime < 0.07) return;
      lastCrackleSoundTime = now;

      // Authentic crystalline Song-glaze ice-crackle ping (dual high-Q glassy harmonics)
      const baseFreq = 3100 + Math.random() * 2600;
      const osc1 = c.createOscillator();
      const osc2 = c.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(baseFreq, now);
      osc2.frequency.setValueAtTime(baseFreq * 1.47, now);

      const gain = c.createGain();
      const peak = Math.min(0.11, 0.03 + intensity * 0.075);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16 + Math.random() * 0.12);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(masterGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.3);
      osc2.stop(now + 0.3);
    },

    onPorcelainTap(normalizedHeight: number, radius: number) {
      const c = ensureContext();
      if (!c || !masterGain) return;
      const now = c.currentTime;

      // Modal porcelain chime: narrower radius & higher rim ring brighter; wide belly rings deeper
      const fundamental = Math.max(
        420,
        Math.min(1380, 920 - radius * 290 + normalizedHeight * 240)
      );
      const modes = [
        { ratio: 1.0, amp: 0.14, decay: 1.45 },
        { ratio: 2.71, amp: 0.065, decay: 0.72 },
        { ratio: 4.92, amp: 0.028, decay: 0.32 },
      ];

      modes.forEach((m) => {
        const osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(fundamental * m.ratio, now);

        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(m.amp, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + m.decay);

        osc.connect(g);
        g.connect(masterGain!);
        osc.start(now);
        osc.stop(now + m.decay + 0.04);
      });
    },

    setMuted(nextMuted: boolean) {
      muted = nextMuted;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.65, ctx.currentTime, 0.05);
      }
    },

    dispose() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', unlockOnGesture);
      }
      if (ctx) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}
