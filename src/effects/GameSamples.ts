const clips = {
  ignition: 'engine/01-engine-ignition',
  high: 'engine/04-engine-high-loop',
  brake: 'terrain/06-brake-sand',
  skid: 'terrain/07-skid-gravel',
  wood: 'terrain/08-hit-wood',
  rock: 'terrain/09-hit-rock',
  metal: 'terrain/10-hit-metal',
  landing: 'terrain/11-hard-landing',
  rollover: 'terrain/12-rollover',
  crowd: 'ambience/village-cheer',
  fuelTick: 'menu/27-low-fuel-ticks',
  click: 'menu/13-menu-click',
  win: 'menu/16-race-win',
  loss: 'menu/17-race-loss',
  retry: 'menu/18-retry-ready',
  voiceStart: 'voice/19-arash-start',
  voiceJump: 'voice/20-arash-jump',
  voiceLanding: 'voice/21-arash-landing',
  voiceNearCrash: 'voice/22-arash-near-crash',
  voiceHit: 'voice/23-arash-hit',
  voiceWin: 'voice/24-arash-win',
  voiceLoss: 'voice/25-arash-loss',
  voiceRetry: 'voice/26-arash-retry',
  voiceLowFuel: 'voice/28-arash-low-fuel',
} as const;

type Clip = keyof typeof clips;
type Channel = 'menu' | 'ride' | 'voice' | 'ignition' | 'alert';
type Sample = { source: AudioBufferSourceNode; gain: GainNode; endsAt: number };

export class GameSamples {
  private readonly buffers = new Map<Clip, AudioBuffer>();
  private readonly loading = new Map<Clip, Promise<AudioBuffer | null>>();
  private readonly playing: Record<Channel, Set<Sample>> = {
    menu: new Set(), ride: new Set(), voice: new Set(), ignition: new Set(), alert: new Set(),
  };
  private readonly revision: Record<Channel, number> = { menu: 0, ride: 0, voice: 0, ignition: 0, alert: 0 };
  private readonly downloads = new AbortController();
  private crowd: { source: AudioBufferSourceNode; gain: GainNode; target: number } | null = null;

  constructor(private readonly ctx: AudioContext, private readonly output: AudioNode) {}

  public load(clip: Clip): Promise<AudioBuffer | null> {
    const saved = this.loading.get(clip);
    if (saved) return saved;
    const path = new URL(`./assets/audio/gameplay/${clips[clip]}.mp3`, document.baseURI);
    const job = fetch(path, { signal: this.downloads.signal })
      .then(response => {
        if (!response.ok) throw new Error('Audio file unavailable');
        return response.arrayBuffer();
      })
      .then(data => this.ctx.decodeAudioData(data))
      .then(buffer => {
        this.buffers.set(clip, buffer);
        return buffer;
      })
      .catch(() => null);
    this.loading.set(clip, job);
    return job;
  }

  public preload(): void {
    const priority: Clip[] = ['click', 'high', 'ignition', 'voiceStart', 'crowd', 'fuelTick', 'voiceLowFuel'];
    const rest = (Object.keys(clips) as Clip[]).filter(clip => !priority.includes(clip));
    const queue = [...priority, ...rest];
    const worker = async () => {
      for (let clip = queue.shift(); clip && !this.downloads.signal.aborted; clip = queue.shift()) {
        await this.load(clip);
      }
    };
    for (let i = 0; i < 4; i++) void worker();
  }

  public play(clip: Clip, volume: number, channel: Channel = 'ride', delay = 0, waitMs = 0): boolean {
    const buffer = this.buffers.get(clip);
    if (buffer) return this.start(buffer, volume, channel, delay);
    if (!waitMs) return false;
    const revision = this.revision[channel];
    const deadline = performance.now() + waitMs;
    void this.load(clip).then(loaded => {
      if (loaded && performance.now() <= deadline && revision === this.revision[channel]) {
        this.start(loaded, volume, channel, delay);
      }
    });
    return false;
  }

  private start(buffer: AudioBuffer, volume: number, channel: Channel, delay: number): boolean {
    if (this.ctx.state === 'closed' || this.downloads.signal.aborted) return false;
    const voices = this.playing[channel];
    const start = this.ctx.currentTime + delay;
    if (channel === 'voice' && [...voices].some(voice => voice.endsAt > start)) return false;
    if (voices.size >= (channel === 'ride' ? 8 : 4)) return false;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = volume;
    source.connect(gain).connect(this.output);
    const sample = { source, gain, endsAt: start + buffer.duration };
    voices.add(sample);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      voices.delete(sample);
    };
    source.start(start);
    return true;
  }

  public stop(channel: Channel): void {
    this.revision[channel]++;
    for (const { source, gain } of this.playing[channel]) {
      gain.disconnect();
      source.stop();
    }
    this.playing[channel].clear();
  }

  public setCrowdVolume(volume: number): void {
    if (!this.crowd && volume > 0) {
      const buffer = this.buffers.get('crowd');
      if (!buffer) return;
      const source = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = 0;
      source.connect(gain).connect(this.output);
      source.start();
      this.crowd = { source, gain, target: 0 };
    }
    if (this.crowd && (volume === 0 || Math.abs(volume - this.crowd.target) >= .004) &&
        this.crowd.target !== volume) {
      this.crowd.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, .13);
      this.crowd.target = volume;
    }
  }

  public stopRide(): void {
    if (this.crowd) {
      this.crowd.source.stop();
      this.crowd.source.disconnect();
      this.crowd.gain.disconnect();
      this.crowd = null;
    }
    this.stop('alert');
    this.stop('ignition');
    this.stop('ride');
    this.stop('voice');
  }

  public destroy(): void {
    this.downloads.abort();
    this.stop('menu');
    this.stopRide();
    this.buffers.clear();
    this.loading.clear();
  }
}
