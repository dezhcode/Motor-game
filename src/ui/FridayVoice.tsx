import { useEffect, useRef, useState } from 'react';
import { Round } from './rally/Controls';

type VoiceState = 'ready' | 'playing' | 'ended' | 'failed';

export function FridayVoice({ scene, enabled, onEnable, autoplayDelay = 0 }:
  { scene: string; enabled: boolean; onEnable?: () => void; autoplayDelay?: number }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const pausedScene = useRef<string | null>(null);
  const [playback, setPlayback] = useState<{ scene: string; state: VoiceState }>();
  const state = playback?.scene === scene ? playback.state : 'ready';
  const source = new URL(`./assets/audio/friday/${scene}.mp3`, document.baseURI).href;
  const update = (next: VoiceState) => setPlayback({ scene, state: next });

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !enabled) return;

    const pause = () => audio.pause();
    const syncPlayback = () => {
      if (document.hidden) pause();
      else if (pausedScene.current !== scene && audio.paused && !audio.ended) {
        // The play button is available when autoplay requires a gesture.
        void audio.play().catch(() => {});
      }
    };
    const timer = autoplayDelay ? window.setTimeout(syncPlayback, autoplayDelay) : undefined;
    if (!autoplayDelay) syncPlayback();
    document.addEventListener('visibilitychange', syncPlayback);
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', syncPlayback);
    return () => {
      clearTimeout(timer);
      pause();
      document.removeEventListener('visibilitychange', syncPlayback);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', syncPlayback);
    };
  }, [scene, enabled, onEnable, autoplayDelay]);

  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio || !enabled) return;
    if (!audio.paused) {
      pausedScene.current = scene;
      audio.pause();
      return;
    }
    pausedScene.current = null;
    if (audio.error) audio.load();
    if (audio.ended) audio.currentTime = 0;
    void audio.play().catch(() => {});
  };

  const label = onEnable ? 'روشن کردن صدای داستان' : !enabled ? 'صدای داستان خاموش است' : state === 'playing' ? 'مکث صدای داستان' :
    state === 'ended' ? 'پخش دوبارهٔ صدای قاب' : state === 'failed' ? 'تلاش دوباره برای پخش صدا' : 'پخش صدای داستان';
  const icon = !enabled ? 'mute' : state === 'playing' ? 'pause' : state === 'ended' ? 'retry' : 'play';

  return (
    <>
      <audio ref={audioRef} src={source} preload={enabled ? 'auto' : 'none'}
        onPlaying={() => update('playing')} onPause={() => update('ready')}
        onEnded={() => update('ended')} onError={() => update('failed')} />
      <Round icon={icon} className="friday-voice" aria-label={label} title={label}
        onClick={onEnable ?? togglePlayback} disabled={!enabled && !onEnable} />
    </>
  );
}
