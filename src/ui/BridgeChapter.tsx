import { useEffect, useRef, useState } from 'react';
import { BRIDGE_DIALOGUE, BRIDGE_SHOTS, BRIDGE_TITLE, bridgeArt, bridgeVoice } from '../story/bridgeDialogue';
import { MenuButton } from './MenuControls';
import { RaceActionIcon } from './GameUiArtwork';
import './friday-chapter.css';

type Playback = 'ready' | 'playing' | 'ended' | 'failed';

interface Props {
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onRace: () => void;
  onExit: () => void;
}

export function BridgeChapter({ active, muted, onToggleMute, onRace, onExit }: Props) {
  const player = useRef<HTMLAudioElement>(null);
  const attempted = useRef(false);
  const [playback, setPlayback] = useState<Playback>('ready');
  const [time, setTime] = useState(0);
  const frame = BRIDGE_SHOTS.reduce<(typeof BRIDGE_SHOTS)[number]>((current, shot) =>
    shot.start <= time ? shot : current, BRIDGE_SHOTS[0]);
  const line = BRIDGE_DIALOGUE.find(cue => cue.start <= time && time < cue.end);
  const ended = playback === 'ended';
  const playing = playback === 'playing';

  useEffect(() => {
    const audio = player.current;
    if (!audio) return;
    if (!active) {
      audio.pause();
      return;
    }
    const start = window.setTimeout(() => {
      if (attempted.current) return;
      attempted.current = true;
      void audio.play().catch(() => {});
    }, 0);
    return () => {
      window.clearTimeout(start);
      audio.pause();
    };
  }, [active]);

  useEffect(() => {
    // Load the other panels ahead of their cuts on the audio timeline.
    const images = BRIDGE_SHOTS.slice(1).map(shot => {
      const image = new Image();
      image.src = bridgeArt(shot.file);
      return image;
    });
    return () => { images.length = 0; };
  }, []);

  const togglePlayback = () => {
    const audio = player.current;
    if (!audio || !active) return;
    if (!audio.paused) {
      audio.pause();
    } else {
      if (audio.error) audio.load();
      if (audio.ended) {
        audio.currentTime = 0;
        setTime(0);
      }
      void audio.play().catch(() => {});
    }
  };
  const playLabel = playing ? 'مکث' : ended ? 'پخش دوباره' : 'پخش گفت‌وگو';

  return (
    <section className="friday-chapter bridge-chapter" dir="rtl" aria-label="آشنایی آرش و رها">
      <audio ref={player} src={bridgeVoice()} preload="auto" muted={muted}
        onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
        onPlaying={() => setPlayback('playing')}
        onPause={event => { if (!event.currentTarget.ended) setPlayback('ready'); }}
        onEnded={() => setPlayback('ended')} onError={() => setPlayback('failed')} />
      <img className="friday-frame" src={bridgeArt(frame.file)} alt="" draggable={false} />
      <header className="friday-header">
        <div className="friday-heading"><span>مرحلهٔ دوم</span><h1>{BRIDGE_TITLE}</h1></div>
        <div className="friday-tools">
          <MenuButton className="friday-action friday-voice" aria-label={playLabel} title={playLabel}
            disabled={!active} onClick={togglePlayback}>
            <RaceActionIcon kind={playing ? 'pause' : ended ? 'restart' : 'play'} />
          </MenuButton>
          <MenuButton className="friday-action friday-voice" aria-label={muted ? 'روشن کردن صدا' : 'خاموش کردن صدا'}
            aria-pressed={!muted} onClick={onToggleMute}>
            <RaceActionIcon kind="sound" active={!muted} />
          </MenuButton>
          <MenuButton className="friday-action" onClick={onExit}>مرحله‌ها</MenuButton>
        </div>
      </header>
      <div className="friday-caption">
        <div className="friday-copy" aria-live="off">
          {line ? <p><strong>{line.speaker}</strong> — {line.line}</p>
            : playback === 'failed' ? <p>صدا بارگذاری نشد. می‌توانی دوباره پخش کنی یا مسیر را شروع کنی.</p>
            : <h2>{ended ? 'صبح روز بعد' : frame.title}</h2>}
        </div>
        <MenuButton tone={ended ? 'amber' : undefined} className="friday-action"
          onClick={() => { player.current?.pause(); onRace(); }}>
          {ended ? 'شروع مرحله' : 'رد کردن گفت‌وگو'}
        </MenuButton>
      </div>
    </section>
  );
}
