import { useEffect, useRef, useState } from 'react';
import { BRIDGE_PANELS, BRIDGE_TITLE, bridgeArt, bridgeVoice } from '../story/bridgeDialogue';
import { FRIDAY_NAMES, fridayArt } from '../story/dustyFridays';
import { MenuButton, menuNumber } from './MenuControls';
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
  const attempted = useRef<string | undefined>(undefined);
  const [panel, setPanel] = useState(0);
  const [playback, setPlayback] = useState<Playback>('ready');
  const [time, setTime] = useState(0);
  const { file, title, start, dialogue } = BRIDGE_PANELS[panel];
  const currentLine = dialogue.reduce((line, cue) => cue.start <= start + time ? cue : line, dialogue[0]);
  const next = BRIDGE_PANELS[panel + 1];
  const playing = playback === 'playing';

  useEffect(() => {
    const audio = player.current;
    if (!audio) return;
    if (!active) {
      audio.pause();
      return;
    }
    const delay = window.setTimeout(() => {
      if (attempted.current === file) return;
      attempted.current = file;
      void audio.play().catch(() => {});
    }, 0);
    return () => {
      window.clearTimeout(delay);
      audio.pause();
    };
  }, [active, file]);

  useEffect(() => {
    if (!next) return;
    const image = new Image();
    image.src = bridgeArt(next.file);
  }, [next]);

  const togglePlayback = () => {
    const audio = player.current;
    if (!audio || !active) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    if (audio.error) audio.load();
    if (audio.ended) {
      audio.currentTime = 0;
      setTime(0);
    }
    void audio.play().catch(() => {});
  };

  const startRace = () => {
    player.current?.pause();
    onRace();
  };
  const advance = () => {
    if (!next) {
      startRace();
      return;
    }
    player.current?.pause();
    setPlayback('ready');
    setTime(0);
    setPanel(panel + 1);
  };
  const playLabel = playing ? 'مکث' : playback === 'ended' ? 'پخش دوبارهٔ قاب' : 'پخش گفت‌وگو';

  return (
    <section className="friday-chapter bridge-chapter" dir="rtl" aria-label="آشنایی آرش و رها">
      <audio key={file} ref={player} src={bridgeVoice(file)} preload="auto" muted={muted}
        onTimeUpdate={event => setTime(event.currentTarget.currentTime)}
        onPlaying={() => setPlayback('playing')}
        onPause={event => { if (!event.currentTarget.ended) setPlayback('ready'); }}
        onEnded={() => setPlayback('ended')} onError={() => setPlayback('failed')} />
      <img className="friday-frame" src={bridgeArt(file)} alt="" draggable={false} />
      <header className="friday-header">
        <div className="friday-heading"><span>مرحلهٔ دوم</span><h1>{BRIDGE_TITLE}</h1></div>
        <div className="friday-tools">
          <MenuButton className="friday-action friday-voice" aria-label={playLabel} title={playLabel}
            disabled={!active} onClick={togglePlayback}>
            <RaceActionIcon kind={playing ? 'pause' : playback === 'ended' ? 'restart' : 'play'} />
          </MenuButton>
          <MenuButton className="friday-action friday-voice" aria-label={muted ? 'روشن کردن صدا' : 'خاموش کردن صدا'}
            aria-pressed={!muted} onClick={onToggleMute}>
            <RaceActionIcon kind="sound" active={!muted} />
          </MenuButton>
          <MenuButton className="friday-action" aria-label="رد کردن گفت‌وگو" onClick={startRace}>رد کردن</MenuButton>
          <MenuButton className="friday-action" onClick={onExit}>مرحله‌ها</MenuButton>
        </div>
      </header>
      <div className="friday-caption">
        <div className="friday-portrait" aria-hidden="true">
          <img src={fridayArt(currentLine.speaker)} alt="" draggable={false} />
        </div>
        <div className="friday-copy">
          <div className="friday-scene-meta">
            <h2>{title}</h2>
            <span>قاب {menuNumber.format(panel + 1)} از {menuNumber.format(BRIDGE_PANELS.length)}</span>
            <span className="bridge-speaker">{FRIDAY_NAMES[currentLine.speaker]}</span>
          </div>
          <p className="bridge-line">{currentLine.line}</p>
          {playback === 'failed' && <p role="status">صدای این قاب بارگذاری نشد.</p>}
        </div>
        <div className="friday-nav">
          <MenuButton tone="amber" icon={next ? 'left' : 'play'} className="friday-action" onClick={advance}>
            {next ? 'بعدی' : 'شروع مرحله'}
          </MenuButton>
        </div>
      </div>
    </section>
  );
}
