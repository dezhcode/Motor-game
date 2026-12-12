import { useEffect, useRef, useState } from 'react';
import { BRIDGE_PANELS, BRIDGE_TITLE, bridgeArt, bridgeVoice } from '../story/bridgeDialogue';
import type { StoryboardPanel } from '../story/storyboard';
import { FRIDAY_NAMES } from '../story/dustyFridays';
import { RallyButton, Round } from './rally/Controls';
import { StoryFrame } from './StoryFrame';

export interface ChapterProps {
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRace: () => void;
  onExit: () => void;
}

export function BridgeChapter(props: ChapterProps) {
  return <StoryboardChapter {...props} story="bridge" chapter="مرحلهٔ دوم" title={BRIDGE_TITLE}
    ariaLabel="آشنایی آرش و رها" panels={BRIDGE_PANELS} art={bridgeArt} voice={bridgeVoice} />;
}

interface StoryboardProps extends ChapterProps {
  story: 'bridge' | 'windcatcher';
  chapter: string;
  title: string;
  ariaLabel: string;
  panels: readonly StoryboardPanel[];
  art: (file: string) => string;
  voice: (file: string) => string;
}

export function usePanelVoice(frame: StoryboardPanel, src: string, active: boolean, muted: boolean) {
  const player = useRef<HTMLAudioElement>(null);
  const [playback, setPlayback] = useState<'ready' | 'playing' | 'ended' | 'failed'>('ready');
  const [line, setLine] = useState(frame.dialogue[0]);
  const paused = useRef(false);

  useEffect(() => {
    const audio = player.current;
    if (!active || !audio) return;
    const run = () => {
      if (document.hidden) audio.pause();
      else if (!paused.current && !audio.ended) void audio.play().catch(() => {});
    };
    const timer = window.setTimeout(run, 0);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', run);
      audio.pause();
    };
  }, [active, src]);

  const toggle = () => {
    const audio = player.current;
    if (!audio || !active) return;
    paused.current = !audio.paused;
    if (!audio.paused) return audio.pause();
    if (audio.error) audio.load();
    if (audio.ended) {
      audio.currentTime = 0;
      setLine(frame.dialogue[0]);
    }
    void audio.play().catch(() => {});
  };
  const sync = (time: number) => {
    const at = frame.start + time;
    setLine(frame.dialogue.reduce((current, cue) => cue.start <= at ? cue : current, frame.dialogue[0]));
  };
  const playing = playback === 'playing';
  const label = playing ? 'مکث' : playback === 'ended' ? 'پخش دوبارهٔ قاب' :
    playback === 'failed' ? 'تلاش دوباره برای پخش صدا' : 'پخش گفت‌وگو';
  const audio = <audio ref={player} src={src} preload="auto" muted={muted}
    onTimeUpdate={e => sync(e.currentTarget.currentTime)}
    onPlaying={() => setPlayback('playing')}
    onPause={e => { if (!e.currentTarget.ended) setPlayback('ready'); }}
    onEnded={() => { sync(Infinity); setPlayback('ended'); }} onError={() => setPlayback('failed')} />;
  const control = <Round icon={playing ? 'pause' : playback === 'ended' ? 'retry' : 'play'}
    className="friday-voice" aria-label={label} title={label} disabled={!active} onClick={toggle} />;
  return { audio, control, line, failed: playback === 'failed', stop: () => player.current?.pause() };
}

export function StoryboardChapter(props: StoryboardProps) {
  const [index, setIndex] = useState(0);
  // A new player per panel resets caption, playback state and manual pause together.
  return <SpokenFrame key={index} {...props} index={index} advance={() => setIndex(index + 1)}/>;
}

function SpokenFrame({ active, muted, onToggleMute, onRace, onExit, chapter, story,
  title, ariaLabel, panels, art, voice, index, advance }: StoryboardProps & { index: number; advance: () => void }) {
  const frame = panels[index];
  const sound = usePanelVoice(frame, voice(frame.file), active, muted);
  const next = panels[index + 1];
  useEffect(() => {
    if (next) new Image().src = art(next.file);
  }, [art, next]);
  const start = () => { sound.stop(); onRace(); };
  return <StoryFrame story={story} label={ariaLabel} chapter={chapter} title={title}
    scene={frame.title} src={art(frame.file)} index={index} total={panels.length}
    speaker={sound.line.speaker} name={FRIDAY_NAMES[sound.line.speaker]} line={sound.line.line}
    dialogue={frame.dialogue} tools={<>
      {sound.audio}{sound.control}
      <Round icon={muted ? 'mute' : 'sound'} aria-label={muted ? 'روشن کردن صدا' : 'خاموش کردن صدا'}
        aria-pressed={!muted} onClick={onToggleMute} />
      <RallyButton tone="ink" className="story-skip" w={224} h={92} icon="skip" aria-label="رد کردن گفت‌وگو" onClick={start}>رد کردن</RallyButton>
      <RallyButton tone="ink" w={238} h={92} icon="map" onClick={onExit}>مرحله‌ها</RallyButton>
    </>} details={sound.failed && <p role="status">صدای این قاب بارگذاری نشد.</p>}>
    {next ? <RallyButton tone="sunny" w={242} h={110} icon="left" onClick={advance}>بعدی</RallyButton> :
      <RallyButton className="story-start" tone="sunny" w={332} h={110} icon="play" onClick={start}>شروع مرحله</RallyButton>}
  </StoryFrame>;
}
