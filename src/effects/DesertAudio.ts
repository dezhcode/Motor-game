import type { RoadSurface } from '../track/desertTrackData';
import type { WindcatcherRideLine } from '../story/windcatcherDialogue';
import {
  createInitialEngineAudioState,
  ENGINE_AUDIO_PATH,
  ENGINE_AUDIO_SEGMENTS,
  GEAR_SHIFT_AUDIO_PATH,
  SHIFT_BARK_SEGMENTS,
  stepEngineAudioMix,
  motorcycleThrottleMix,
  type EngineAudioState,
} from './EngineAudioModel';
import type { CrashReason } from '../physics/PhysicsWorld';
import type { DynamicObstacleDef } from '../track/desertTrackData';
import { GameSamples } from './GameSamples';
import { pickupNotes } from './PickupSound';

function decodeRiffPcmFallback(ctx: AudioContext, arrayBuffer: ArrayBuffer): AudioBuffer {
  const view = new DataView(arrayBuffer);
  if (view.byteLength < 44) throw new Error('Invalid WAV size');
  let pos = 12;
  let channels = 2;
  let sampleRate = 44100;
  let bitsPerSample = 16;
  let realFormat = 1;
  let dataOffset = 0;
  let dataSize = 0;

  while (pos + 8 <= view.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(pos),
      view.getUint8(pos + 1),
      view.getUint8(pos + 2),
      view.getUint8(pos + 3)
    );
    const size = view.getUint32(pos + 4, true);
    const chunkStart = pos + 8;

    if (id === 'fmt ' && size >= 16) {
      const fmtTag = view.getUint16(chunkStart, true);
      channels = view.getUint16(chunkStart + 2, true);
      sampleRate = view.getUint32(chunkStart + 4, true);
      bitsPerSample = view.getUint16(chunkStart + 14, true);
      realFormat =
        fmtTag === 0xfffe && size >= 26 ? view.getUint16(chunkStart + 24, true) : fmtTag;
    } else if (id === 'data') {
      dataOffset = chunkStart;
      dataSize = Math.min(size, view.byteLength - chunkStart);
      break;
    }
    pos = chunkStart + size + (size % 2);
  }

  if (!dataOffset || !dataSize) throw new Error('Missing WAV data chunk');

  const bytesPerSample = Math.max(1, bitsPerSample >> 3);
  const frameStride = channels * bytesPerSample;
  const frameCount = Math.floor(dataSize / frameStride);
  const out = ctx.createBuffer(channels, frameCount, sampleRate);
  const channelData = Array.from({ length: channels }, (_, c) => out.getChannelData(c));
  const bytes = new Uint8Array(arrayBuffer);

  for (let i = 0; i < frameCount; i++) {
    const frameOff = dataOffset + i * frameStride;
    for (let c = 0; c < channels; c++) {
      const off = frameOff + c * bytesPerSample;
      let sample = 0;
      if (realFormat === 1 && bitsPerSample === 24) {
        let v = bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16);
        if (v & 0x800000) v |= ~0xffffff;
        sample = v / 8388608;
      } else if (realFormat === 1 && bitsPerSample === 16) {
        sample = view.getInt16(off, true) / 32768;
      } else if (realFormat === 1 && bitsPerSample === 32) {
        sample = view.getInt32(off, true) / 2147483648;
      } else if (realFormat === 3 && bitsPerSample === 32) {
        sample = view.getFloat32(off, true);
      }
      channelData[c][i] = sample;
    }
  }
  return out;
}

function buildSeamlessLoopBuffer(
  ctx: AudioContext,
  source: AudioBuffer,
  startSec: number,
  endSec: number,
  crossfadeSec: number
): AudioBuffer {
  const sr = source.sampleRate;
  const startIdx = Math.max(0, Math.min(source.length - 1, Math.floor(startSec * sr)));
  const endIdx = Math.max(startIdx + 64, Math.min(source.length, Math.floor(endSec * sr)));
  const rawLen = endIdx - startIdx;
  const fadeLen = Math.min(Math.floor(crossfadeSec * sr), Math.floor(rawLen / 4));
  const outLen = Math.max(32, rawLen - fadeLen);

  const out = ctx.createBuffer(source.numberOfChannels, outLen, sr);
  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    const src = source.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let k = 0; k < fadeLen; k++) {
      const t = (k + 0.5) / fadeLen;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      dst[k] = src[endIdx - fadeLen + k] * fadeOut + src[startIdx + k] * fadeIn;
    }
    for (let i = fadeLen; i < outLen; i++) {
      dst[i] = src[startIdx + i];
    }
  }
  return out;
}

function buildOneShotSliceBuffer(
  ctx: AudioContext,
  source: AudioBuffer,
  startSec: number,
  endSec: number,
  fadeInSec = 0.01,
  fadeOutSec = 0.055
): AudioBuffer {
  const sr = source.sampleRate;
  const startIdx = Math.max(0, Math.min(source.length - 1, Math.floor(startSec * sr)));
  const endIdx = Math.max(startIdx + 64, Math.min(source.length, Math.floor(endSec * sr)));
  const outLen = endIdx - startIdx;
  const fadeInSamples = Math.min(Math.floor(fadeInSec * sr), Math.floor(outLen / 4));
  const fadeOutSamples = Math.min(Math.floor(fadeOutSec * sr), Math.floor(outLen / 2));

  const out = ctx.createBuffer(source.numberOfChannels, outLen, sr);
  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    const src = source.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < outLen; i++) {
      let env = 1;
      if (i < fadeInSamples) env *= (i + 1) / fadeInSamples;
      if (i >= outLen - fadeOutSamples) env *= (outLen - i) / fadeOutSamples;
      dst[i] = src[startIdx + i] * env;
    }
  }
  return out;
}

function buildWarmNoiseBuffer(ctx: AudioContext, durationSec = 2.0): AudioBuffer {
  const frames = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < frames; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.14));
  }
  return buffer;
}

// Preserve the normal mix level while rounding off transients before they
// reach the speaker. The pad gives the shaper room to handle inputs above 1.
function connectRideOutput(ctx: AudioContext, input: AudioNode): void {
  const pad = ctx.createGain();
  pad.gain.value = .5;
  const guard = ctx.createWaveShaper();
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const sample = 4 * i / (curve.length - 1) - 2;
    const magnitude = Math.abs(sample);
    const limited = magnitude <= .76 ? magnitude : .76 + .21 * (1 - Math.exp(-((magnitude - .76) / .21)));
    curve[i] = Math.sign(sample) * limited;
  }
  guard.curve = curve;
  input.connect(pad).connect(guard).connect(ctx.destination);
}

export interface EngineUpdateFeedback {
  justShiftedUp: boolean;
  gear: 1 | 2 | 3 | 4;
  rpm: number;
}

export class DesertAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private enginePresence: BiquadFilterNode | null = null;
  private motorcycleLoad = 0;

  private idleGain: GainNode | null = null;
  private coastGain: GainNode | null = null;
  private midGain: GainNode | null = null;
  private peakGain: GainNode | null = null;

  private idleSource: AudioBufferSourceNode | null = null;
  private coastSource: AudioBufferSourceNode | null = null;
  private midSource: AudioBufferSourceNode | null = null;
  private peakSource: AudioBufferSourceNode | null = null;

  private idleBuffer: AudioBuffer | null = null;
  private coastBuffer: AudioBuffer | null = null;
  private midBuffer: AudioBuffer | null = null;
  private peakBuffer: AudioBuffer | null = null;

  private barkBuffers: AudioBuffer[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private sandSource: AudioBufferSourceNode | null = null;
  private sandFilter: BiquadFilterNode | null = null;
  private sandGain: GainNode | null = null;
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private loadPromise: Promise<void> | null = null;
  private samples: GameSamples | null = null;
  private useMotorcycleSamples = true;
  private readiedEngine = false;
  private scriptedRide = false;
  private brakingOnSand = false;
  private skidding = false;
  private nearCrash = false;
  private lastSkidCue = -10;
  private lastWoodRoll = -10;
  private lastCobbleRoll = -10;
  private lastRideVoice = -10;
  private lowFuelAlert = false;
  private nextFuelTick = 0;
  private nextBirdAt = 0;
  private engineState: EngineAudioState = createInitialEngineAudioState();
  private muted = false;
  private destroyed = false;
  private readonly pickupVoices = new Set<OscillatorNode>();

  public playPickup(kind: 'coin' | 'fuel', sequence = 0, delay = 0): void {
    if (this.muted || this.destroyed || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    // Bound polyphony when several closely spaced pickups are touched together.
    if (this.pickupVoices.size >= 30) return;
    for (const note of pickupNotes(kind, sequence)) {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      const now = ctx.currentTime + Math.min(.15, Math.max(0, delay)) + note.offset;
      oscillator.type = note.type;
      oscillator.frequency.setValueAtTime(note.frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(note.endFrequency, now + note.duration);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(note.gain, now + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, now + note.duration);
      oscillator.connect(gain);
      gain.connect(this.compressor ?? ctx.destination);
      this.pickupVoices.add(oscillator);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); this.pickupVoices.delete(oscillator); };
      oscillator.start(now);
      oscillator.stop(now + note.duration + .01);
    }
  }

  private stopPickupVoices(): void {
    for (const voice of this.pickupVoices) { try { voice.stop(); } catch { /* Already stopped. */ } }
    this.pickupVoices.clear();
  }

  public unlock(): void {
    if (this.muted || this.destroyed) return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.ensureAudioGraph();
    } catch {
      // Audio unavailable
    }
  }

  private ensureAudioGraph(): void {
    if (!this.ctx || this.masterGain) return;

    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1600;
    filter.Q.value = 0.75;

    const master = this.ctx.createGain();
    master.gain.value = 0;

    const idleGain = this.ctx.createGain();
    const coastGain = this.ctx.createGain();
    const midGain = this.ctx.createGain();
    const peakGain = this.ctx.createGain();
    idleGain.gain.value = 0;
    coastGain.gain.value = 0;
    midGain.gain.value = 0;
    peakGain.gain.value = 0;

    idleGain.connect(filter);
    coastGain.connect(filter);
    midGain.connect(filter);
    peakGain.connect(filter);
    const presence = this.ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 620;
    presence.Q.value = .8;
    presence.gain.value = 0;
    filter.connect(presence).connect(master);
    master.connect(compressor);

    // Terrain sand rolling & airborne wind noise buses
    this.noiseBuffer = buildWarmNoiseBuffer(this.ctx, 2.0);

    const sandFilter = this.ctx.createBiquadFilter();
    sandFilter.type = 'bandpass';
    sandFilter.frequency.value = 620;
    sandFilter.Q.value = 0.9;
    const sandGain = this.ctx.createGain();
    sandGain.gain.value = 0;
    sandFilter.connect(sandGain);
    sandGain.connect(compressor);

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 440;
    windFilter.Q.value = 0.65;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0;
    windFilter.connect(windGain);
    windGain.connect(compressor);

    connectRideOutput(this.ctx, compressor);

    this.compressor = compressor;
    this.samples = new GameSamples(this.ctx, compressor);
    this.samples.preload();
    this.masterFilter = filter;
    this.enginePresence = presence;
    this.masterGain = master;
    this.idleGain = idleGain;
    this.coastGain = coastGain;
    this.midGain = midGain;
    this.peakGain = peakGain;
    this.sandFilter = sandFilter;
    this.sandGain = sandGain;
    this.windFilter = windFilter;
    this.windGain = windGain;
  }

  private async decodeWavUrl(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const rawBuffer = await response.arrayBuffer();
      if (this.destroyed) return null;
      try {
        return await ctx.decodeAudioData(rawBuffer.slice(0));
      } catch {
        return decodeRiffPcmFallback(ctx, rawBuffer);
      }
    } catch {
      return null;
    }
  }

  private async ensureLoadedAndStarted(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.destroyed) return;

    if (!this.peakBuffer) {
      if (!this.loadPromise) {
        const load = async () => {
          if (this.useMotorcycleSamples && this.samples) {
            const high = await this.samples.load('high');
            if (this.destroyed || this.loadPromise !== job) return;
            if (high) {
              this.peakBuffer = buildSeamlessLoopBuffer(ctx, high, 0, high.duration, .045);
              return;
            }
          }
          const [engineDecoded, gearDecoded] = await Promise.all([
            this.decodeWavUrl(ctx, ENGINE_AUDIO_PATH),
            this.useMotorcycleSamples ? null : this.decodeWavUrl(ctx, GEAR_SHIFT_AUDIO_PATH),
          ]);
          if (this.destroyed || this.loadPromise !== job) return;

          if (engineDecoded) {
            const seg = ENGINE_AUDIO_SEGMENTS;
            this.peakBuffer = buildSeamlessLoopBuffer(
              ctx,
              engineDecoded,
              seg.peakStartSec,
              seg.peakEndSec,
              seg.loopCrossfadeSec
            );
            if (this.useMotorcycleSamples) return;
            this.idleBuffer = buildSeamlessLoopBuffer(
              ctx,
              engineDecoded,
              seg.idleStartSec,
              seg.idleEndSec,
              seg.loopCrossfadeSec
            );
            this.coastBuffer = buildSeamlessLoopBuffer(
              ctx,
              engineDecoded,
              seg.coastStartSec,
              seg.coastEndSec,
              seg.loopCrossfadeSec
            );
            this.midBuffer = buildSeamlessLoopBuffer(
              ctx,
              engineDecoded,
              seg.midStartSec,
              seg.midEndSec,
              seg.loopCrossfadeSec
            );
          }

          if (gearDecoded && this.barkBuffers.length === 0) {
            this.barkBuffers = SHIFT_BARK_SEGMENTS.map((seg) =>
              buildOneShotSliceBuffer(ctx, gearDecoded, seg.startSec, seg.endSec)
            );
          }
        };
        const job = Promise.resolve().then(load);
        this.loadPromise = job;
      }
      await this.loadPromise;
    }

    if (!this.destroyed) {
      this.startLoopSources();
    }
  }

  private startLoopSources(): void {
    if (
      !this.ctx ||
      !this.peakBuffer ||
      !this.idleGain ||
      !this.coastGain ||
      !this.midGain ||
      !this.peakGain ||
      this.peakSource
    ) {
      return;
    }

    const createLoop = (buffer: AudioBuffer, dest: AudioNode): AudioBufferSourceNode => {
      const src = this.ctx!.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.connect(dest);
      src.start();
      return src;
    };

    if (this.idleBuffer) this.idleSource = createLoop(this.idleBuffer, this.idleGain);
    if (this.coastBuffer) this.coastSource = createLoop(this.coastBuffer, this.coastGain);
    if (this.midBuffer) this.midSource = createLoop(this.midBuffer, this.midGain);
    this.peakSource = createLoop(this.peakBuffer, this.peakGain);

    if (this.noiseBuffer && this.sandFilter && this.windFilter && !this.sandSource) {
      this.sandSource = createLoop(this.noiseBuffer, this.sandFilter);
      this.windSource = createLoop(this.noiseBuffer, this.windFilter);
    }
  }

  private playSubtleExhaustBark(variationIndex: number, gainAmount: number, rate: number): void {
    if (
      this.muted ||
      this.destroyed ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.compressor ||
      this.barkBuffers.length === 0
    ) {
      return;
    }
    const buf = this.barkBuffers[variationIndex % this.barkBuffers.length];
    if (!buf) return;

    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 680;
      bp.Q.value = 0.85;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gainAmount, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + buf.duration / rate);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.compressor);
      src.start(now);
    } catch {
      // Ignore bark error
    }
  }

  private playAirLaunchWhoosh(strength: number): void {
    if (
      this.muted ||
      this.destroyed ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      !this.compressor ||
      !this.noiseBuffer
    ) {
      return;
    }
    try {
      const now = this.ctx.currentTime;
      // Soft air-whoosh + subtle spring top-out tap (no artificial phantom engine rev!)
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220, now);
      filter.frequency.exponentialRampToValueAtTime(520, now + 0.16);
      filter.Q.value = 1.1;

      const gain = this.ctx.createGain();
      const peak = 0.06 + strength * 0.08;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.compressor);
      src.start(now);
      src.stop(now + 0.24);
    } catch {
      // Ignore launch SFX error
    }
  }

  public resetEngineState(): void {
    this.pause();
    this.readiedEngine = false;
    this.brakingOnSand = this.skidding = this.nearCrash = false;
    this.lastSkidCue = this.lastRideVoice = this.lastWoodRoll = this.lastCobbleRoll = -10;
    this.engineState = createInitialEngineAudioState();
  }

  public updateRaceAmbience({ lowFuel, crowdIntensity, windExposure, gust = 0, speedMps, elevation }: {
    lowFuel: boolean;
    crowdIntensity: number;
    windExposure: number;
    gust?: number;
    speedMps: number;
    elevation: number;
  }): void {
    if (!lowFuel && this.lowFuelAlert) {
      this.lowFuelAlert = false;
      this.samples?.stop('alert');
    }
    if (this.muted || this.destroyed || this.ctx?.state !== 'running' || !this.samples) return;
    const now = this.ctx.currentTime;
    const speed = Math.min(1, Math.abs(speedMps) / 14);
    const exposure = Math.max(0, Math.min(1, (elevation - 5) / 13));
    const wind = Math.min(1, windExposure * (.59 + .16 * speed + .09 * exposure) + gust * .36);
    this.samples.setAmbienceVolume('wind', wind * (lowFuel ? .40 : 1));
    this.samples.setAmbienceVolume('crowd', crowdIntensity * (lowFuel ? .28 : .52));

    if (this.nextBirdAt === 0) this.nextBirdAt = now + 8 + 4 * Math.random();
    if (!lowFuel && crowdIntensity < .22 && now >= this.nextBirdAt) {
      const played = this.samples.play('bird', .23, 'ambience');
      this.nextBirdAt = now + (played ? 14 + 12 * Math.random() : 1);
    }
    if (!lowFuel) return;
    if (!this.lowFuelAlert) {
      this.lowFuelAlert = true;
      this.samples.stop('ambience');
      this.nextFuelTick = now;
    }
    if (now >= this.nextFuelTick) {
      this.samples.play('fuelTick', .52, 'alert', 0, 300);
      this.nextFuelTick = now + 1.7;
    }
  }

  public stopRaceAmbience(): void {
    this.samples?.stopAmbience();
    this.lowFuelAlert = false;
    this.nextBirdAt = 0;
  }

  public playMenuClick(): void {
    if (this.muted || this.destroyed) return;
    this.unlock();
    this.samples?.play('click', .25, 'menu', 0, 300);
  }

  public playGarageUpgrade(): void {
    if (this.muted || this.destroyed) return;
    this.unlock();
    this.samples?.play('upgrade', .82, 'menu', 0, 500);
  }

  public playWindcatcherLine(cue: WindcatcherRideLine): void {
    if (this.muted || this.destroyed || this.ctx?.state !== 'running') return;
    this.samples?.stop('voice');
    this.samples?.play(cue, .70, 'voice', 0, 650);
  }

  public startRide(motorcycle: boolean, retry: boolean, scripted = false): void {
    this.scriptedRide = scripted;
    if (motorcycle !== this.useMotorcycleSamples) {
      this.useMotorcycleSamples = motorcycle;
      this.loadPromise = null;
      this.idleBuffer = this.coastBuffer = this.midBuffer = this.peakBuffer = null;
      this.barkBuffers = [];
      for (const source of [this.idleSource, this.coastSource, this.midSource, this.peakSource]) {
        source?.stop();
        source?.disconnect();
      }
      this.idleSource = this.coastSource = this.midSource = this.peakSource = null;
    }
    if (this.muted || this.destroyed) return;
    this.unlock();
    void this.ensureLoadedAndStarted();
    if (retry) this.samples?.play('retry', .31, 'ride', 0, 450);
    if (motorcycle) this.samples?.play('ignition', .44, 'ignition', retry ? .15 : 0, 550);
    if (!scripted) this.samples?.play(retry ? 'voiceRetry' : 'voiceStart', .60, 'voice', .38, 550);
  }

  private playRideVoice(cue: 'voiceJump' | 'voiceLanding' | 'voiceNearCrash' | 'voiceHit'): void {
    if (this.scriptedRide || !this.ctx || this.ctx.currentTime - this.lastRideVoice < 4) return;
    if (this.samples?.play(cue, .54, 'voice')) this.lastRideVoice = this.ctx.currentTime;
  }

  public updateEngine(
    throttle: boolean,
    brake: boolean,
    speedMetersPerSec: number,
    active: boolean,
    dt = 1 / 60,
    rearGrounded = true,
    frontGrounded = true,
    verticalVelY = 0,
    carvingOnSand = false,
    surface?: { onSand: boolean; looseSand?: boolean; onWood?: boolean; onCobble?: boolean; rearSlip: number; tilted: boolean }
  ): EngineUpdateFeedback {
    const wasThrottling = this.engineState.wasThrottling;
    const mix = stepEngineAudioMix(
      this.engineState,
      throttle,
      brake,
      speedMetersPerSec,
      active && !this.muted,
      dt,
      rearGrounded,
      frontGrounded,
      verticalVelY,
      carvingOnSand,
      this.useMotorcycleSamples && surface?.onSand ? surface.rearSlip : 0,
    );

    if (!this.ctx || !this.masterGain || !this.masterFilter) {
      return { justShiftedUp: mix.justShiftedUp, gear: mix.gear, rpm: mix.rpm };
    }
    const now = this.ctx.currentTime;

    if (this.muted || !active || this.ctx.state !== 'running') {
      this.masterGain.gain.setTargetAtTime(0, now, 0.04);
      this.sandGain?.gain.setTargetAtTime(0, now, 0.03);
      this.windGain?.gain.setTargetAtTime(0, now, 0.03);
      return { justShiftedUp: false, gear: mix.gear, rpm: mix.rpm };
    }

    if (!this.readiedEngine) {
      this.readiedEngine = true;
      void this.ensureLoadedAndStarted();
    }
    if (this.useMotorcycleSamples && this.engineState.wasThrottling && !wasThrottling) {
      this.samples?.stop('ignition');
    }
    const speed = Math.abs(speedMetersPerSec);
    if (surface?.onWood && speed > 2 && now - this.lastWoodRoll > Math.max(.19, 1.65 / speed)) {
      if (this.samples?.play('wood', .14)) this.lastWoodRoll = now;
    }
    if (surface?.onCobble && speed > 1.8 && now - this.lastCobbleRoll > Math.max(.105, 1.2 / speed)) {
      this.playContactNoise(500 + Math.random() * 180, Math.min(.09, .031 + speed * .0035), .06);
      this.lastCobbleRoll = now;
    }
    const braking = brake && speedMetersPerSec > 1.6 && !!surface?.onSand;
    const skid = !!surface?.onSand && speed > 2 && Math.abs(surface.rearSlip) > (brake ? .85 : 1.15);
    if (braking && !this.brakingOnSand) this.samples?.play('brake', .49);
    if (skid && !this.skidding && !braking && now - this.lastSkidCue > 1.4) {
      if (this.samples?.play('skid', .39)) this.lastSkidCue = now;
    }
    this.brakingOnSand = braking;
    this.skidding = skid;
    if (surface?.tilted && !this.nearCrash) this.playRideVoice('voiceNearCrash');
    this.nearCrash = !!surface?.tilted;

    if (mix.airLaunchStrength > 0) {
      this.playAirLaunchWhoosh(mix.airLaunchStrength);
      if (mix.airLaunchStrength > .34) this.playRideVoice('voiceJump');
    }

    if (this.useMotorcycleSamples) {
      // Keep the recorded loop running. Open up its volume and midrange as soon
      // as the grip is twisted, even when the bike is still almost stationary.
      const drive = motorcycleThrottleMix(this.motorcycleLoad, mix, throttle && !brake, dt, surface?.rearSlip ?? 0);
      this.motorcycleLoad = drive.load;
      this.peakSource?.playbackRate.setTargetAtTime(drive.playbackRate, now, mix.justShiftedUp ? .035 : .043);
      this.peakGain?.gain.setTargetAtTime(drive.loopGain, now, .029);
      this.masterGain.gain.setTargetAtTime(drive.masterGain, now, .022);
      this.masterFilter.frequency.setTargetAtTime(drive.filterHz, now, .035);
      this.enginePresence?.gain.setTargetAtTime(drive.presenceDb, now, .031);
    } else {
      this.masterGain.gain.setTargetAtTime(mix.masterGain, now, .03);
      this.masterFilter.frequency.setTargetAtTime(mix.filterHz, now, .045);
      this.enginePresence?.gain.setTargetAtTime(0, now, .03);
      if (mix.justShiftedUp) {
        this.playSubtleExhaustBark(mix.barkVariationIndex, 0.15, 0.9 + mix.gear * 0.06);
      } else if (mix.justChokedExhaustPop) {
        this.playSubtleExhaustBark(mix.barkVariationIndex, 0.11, 0.84);
      }
      this.idleGain?.gain.setTargetAtTime(mix.idleGain, now, 0.05);
      this.coastGain?.gain.setTargetAtTime(mix.coastGain, now, 0.05);
      this.midGain?.gain.setTargetAtTime(mix.midGain, now, 0.04);
      this.peakGain?.gain.setTargetAtTime(mix.peakGain, now, 0.04);
      this.idleSource?.playbackRate.setTargetAtTime(mix.idleRate, now, 0.05);
      this.coastSource?.playbackRate.setTargetAtTime(mix.coastRate, now, 0.05);
      this.midSource?.playbackRate.setTargetAtTime(mix.midRate, now, 0.04);
      this.peakSource?.playbackRate.setTargetAtTime(mix.peakRate, now, 0.04);
    }

    const sandGain = this.useMotorcycleSamples
      ? (surface?.onSand ? mix.sandGain + (throttle && !brake ? Math.min(.09, Math.max(0, surface.rearSlip) * .023) : 0) : 0)
      : mix.sandGain;
    this.sandGain?.gain.setTargetAtTime(sandGain * (surface?.onWood ? 0 : surface?.looseSand ? 1.15 : .76), now, 0.04);
    this.sandFilter?.frequency.setTargetAtTime(mix.sandFilterHz, now, 0.05);

    this.windGain?.gain.setTargetAtTime(mix.windGain, now, 0.06);
    this.windFilter?.frequency.setTargetAtTime(mix.windFilterHz, now, 0.08);

    return { justShiftedUp: mix.justShiftedUp, gear: mix.gear, rpm: mix.rpm };
  }

  private playContactNoise(frequency: number, volume: number, duration: number): void {
    if (!this.ctx || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = .85;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    source.connect(filter).connect(gain).connect(this.compressor ?? this.ctx.destination);
    source.start(now, Math.random() * Math.max(0, this.noiseBuffer.duration - duration));
    source.stop(now + duration);
  }

  public playLandingThud(intensity: number, rough: boolean, surface?: RoadSurface): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (rough && intensity >= 5.5) this.playRideVoice('voiceLanding');
    const samplePlayed = rough && this.samples?.play('landing', Math.min(.58, .16 + intensity * .046));
    const now = this.ctx.currentTime;
    const duration = rough ? .13 : .055;
    const impact = this.ctx.createOscillator();
    impact.type = rough ? 'triangle' : 'sine';
    impact.frequency.setValueAtTime(rough ? 112 : 292, now);
    impact.frequency.exponentialRampToValueAtTime(rough ? 42 : 106, now + duration * .9);
    const gain = this.ctx.createGain();
    const volume = rough ? (samplePlayed ? .049 : .075) + intensity * .005 : .025 + intensity * .003;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    impact.connect(gain).connect(this.compressor ?? this.ctx.destination);
    impact.start(now);
    impact.stop(now + duration);
    if (surface) {
      this.playContactNoise(surface === 'cobble' ? 840 : surface === 'wood' ? 640 : 460,
        rough ? .085 : .036, rough ? .11 : .04);
    }
  }

  public playObstacleCollision(strength: number, kind?: DynamicObstacleDef['kind']): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    if (strength >= .55) this.playRideVoice('voiceHit');
    if (kind !== 'cone' && this.samples?.play(kind === 'crate' ? 'wood' : kind === 'barrel' ? 'metal' : 'rock',
      Math.min(.75, .27 + strength * .42))) return;
    try {
      const now = this.ctx.currentTime;
      const dest = this.compressor ?? this.ctx.destination;
      const norm = Math.min(1.2, Math.max(0.25, strength));

      // Wood/barrel hollow impact knock
      const knock = this.ctx.createOscillator();
      const knockGain = this.ctx.createGain();
      knock.type = 'triangle';
      knock.frequency.setValueAtTime(165 + norm * 40, now);
      knock.frequency.exponentialRampToValueAtTime(48, now + 0.11);
      knockGain.gain.setValueAtTime(0.08 + norm * 0.08, now);
      knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      knock.connect(knockGain);
      knockGain.connect(dest);
      knock.start(now);
      knock.stop(now + 0.13);

      // Crisp crate/metal splinter crunch
      if (this.noiseBuffer) {
        const crackSrc = this.ctx.createBufferSource();
        crackSrc.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1350, now);
        bp.Q.value = 1.2;
        const crackGain = this.ctx.createGain();
        crackGain.gain.setValueAtTime(0.07 + norm * 0.08, now);
        crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        crackSrc.connect(bp);
        bp.connect(crackGain);
        crackGain.connect(dest);
        crackSrc.start(now);
        crackSrc.stop(now + 0.14);
      }
    } catch {
      // Ignore audio errors
    }
  }

  public playCrashCollision(reason: CrashReason | null): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.samples?.stopRide();
    this.samples?.play('loss', .46, 'ride', .50, 350);
    this.samples?.play('voiceHit', .58, 'voice', .06, 350);
    if (this.samples?.play(reason === 'hazard_impact' ? 'metal' : reason === 'out_of_bounds' ? 'rock' : 'rollover', .74)) return;
    try {
      const now = this.ctx.currentTime;
      const dest = this.compressor ?? this.ctx.destination;

      // Heavy ground/chassis slam
      const slam = this.ctx.createOscillator();
      const slamGain = this.ctx.createGain();
      slam.type = 'triangle';
      slam.frequency.setValueAtTime(98, now);
      slam.frequency.exponentialRampToValueAtTime(26, now + 0.24);
      slamGain.gain.setValueAtTime(0.18, now);
      slamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      slam.connect(slamGain);
      slamGain.connect(dest);
      slam.start(now);
      slam.stop(now + 0.27);

      // Metallic clang (extra sharp for hazard saw impact)
      const clang = this.ctx.createOscillator();
      const clangGain = this.ctx.createGain();
      clang.type = 'sawtooth';
      clang.frequency.setValueAtTime(reason === 'hazard_impact' ? 760 : 320, now);
      clang.frequency.exponentialRampToValueAtTime(reason === 'hazard_impact' ? 280 : 95, now + 0.18);
      clangGain.gain.setValueAtTime(reason === 'hazard_impact' ? 0.11 : 0.07, now);
      clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      clang.connect(clangGain);
      clangGain.connect(dest);
      clang.start(now);
      clang.stop(now + 0.21);

      // Desert gravel slide scatter tail
      if (this.noiseBuffer) {
        const slideSrc = this.ctx.createBufferSource();
        slideSrc.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, now);
        lp.frequency.exponentialRampToValueAtTime(420, now + 0.34);
        const slideGain = this.ctx.createGain();
        slideGain.gain.setValueAtTime(0.15, now);
        slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        slideSrc.connect(lp);
        lp.connect(slideGain);
        slideGain.connect(dest);
        slideSrc.start(now);
        slideSrc.stop(now + 0.37);
      }
    } catch {
      // Ignore audio errors
    }
  }

  public playFinishChime(won = true, withVoice = true): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    this.samples?.stopRide();
    if (withVoice) this.samples?.play(won ? 'voiceWin' : 'voiceLoss', .62, 'voice', .65, 350);
    if (this.samples?.play(won ? 'win' : 'loss', .56, 'ride', 0, 300) || !won) return;
    try {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime + idx * 0.09;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
      });
    } catch {
      // Ignore audio errors
    }
  }

  public pause(background = false): void {
    this.stopPickupVoices();
    this.samples?.stopRide();
    this.lowFuelAlert = false;
    this.nextBirdAt = 0;
    if (background) this.samples?.stop('menu');
    const now = this.ctx?.currentTime ?? 0;
    this.motorcycleLoad = 0;
    this.masterGain?.gain.setTargetAtTime(0, now, 0.02);
    this.sandGain?.gain.setTargetAtTime(0, now, 0.02);
    this.windGain?.gain.setTargetAtTime(0, now, 0.02);
    if (background && this.ctx?.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.pause(true);
  }

  public destroy(): void {
    this.destroyed = true;
    this.stopPickupVoices();
    this.samples?.destroy();
    this.samples = null;
    try {
      this.idleSource?.stop();
      this.coastSource?.stop();
      this.midSource?.stop();
      this.peakSource?.stop();
      this.sandSource?.stop();
      this.windSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.idleSource = null;
    this.coastSource = null;
    this.midSource = null;
    this.peakSource = null;
    this.sandSource = null;
    this.windSource = null;
    this.idleGain = null;
    this.coastGain = null;
    this.midGain = null;
    this.peakGain = null;
    this.sandGain = null;
    this.sandFilter = null;
    this.windGain = null;
    this.windFilter = null;
    this.compressor = null;
    this.masterFilter = null;
    this.enginePresence = null;
    this.masterGain = null;
    this.idleBuffer = null;
    this.coastBuffer = null;
    this.midBuffer = null;
    this.peakBuffer = null;
    this.barkBuffers = [];
    this.noiseBuffer = null;
    this.ctx = null;
  }
}
