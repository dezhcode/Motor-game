import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { fridayArt, type FridaySpeaker } from '../story/dustyFridays';
import type { StoryboardCue } from '../story/storyboard';
import { MenuCanvas } from './MenuCanvas';
import { menuNumber } from './MenuControls';
import { Plate, Wing } from './rally/Controls';

// [top inset, vertical focal point] in percent, composed around the actors and controls.
const framing = {
  friday: [[2, 0], [0, 60], [1, 10], [0, 26], [10.8, 0], [1.2, 0], [1, 0], [2.2, 0]],
  bridge: [[0, 39], [7.3, 0], [7.7, 0], [7.3, 0]],
  windcatcher: [[0, 4], [3.3, 0]],
};

interface FrameProps {
  story: keyof typeof framing;
  label: string;
  chapter: string;
  title: string;
  scene: string;
  src: string;
  index: number;
  total: number;
  line: string;
  dialogue?: readonly StoryboardCue[];
  speaker?: FridaySpeaker;
  name?: string;
  tools: ReactNode;
  details?: ReactNode;
  children: ReactNode;
}

export function StoryFrame({ story, label, chapter, title, scene, src, index, total, line, dialogue,
  speaker, name, tools, details, children }: FrameProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, [scene]);
  const [offset, focal] = framing[story][index] ?? [0, 0];
  const complete = index === total;
  return <section className={`friday-chapter story-${story}${offset ? ' inset-art' : ''}`}
      dir="rtl" aria-label={label} data-frame={index + 1}
      style={{ '--art-top': offset + '%', '--focus-y': focal + '%' } as CSSProperties}>
    <img className="story-bleed" src={src} alt="" draggable={false} />
    <img className="friday-frame" src={src} alt="" draggable={false} />
    <MenuCanvas full>
      <header className="friday-header">
        <div className="friday-heading"><span>{chapter}</span><h1>{title}</h1><Wing/></div>
        <div className="friday-tools">{tools}</div>
      </header>
      <footer className="friday-caption">
        {speaker && <div className={`story-avatar ${speaker}`} aria-hidden="true">
          <div><img key={speaker} src={fridayArt(speaker)} alt="" /></div>
        </div>}
        <div className="friday-copy">
          <div className="friday-scene-meta">
            <h2 tabIndex={-1} ref={titleRef}>{scene}</h2>
            <span>{complete ? 'مرحلهٔ اول کامل شد' : `قاب ${menuNumber.format(index + 1)} از ${menuNumber.format(total)}`}</span>
            <div className="story-count" aria-hidden="true">
              {Array.from({ length: total }, (_, i) =>
                <i key={i} className={i < index ? 'past' : i === index ? 'current' : ''} />)}
            </div>
            {name && <b className="story-speaker">
              <Plate tone="sunny" w={story === 'friday' ? 312 : 155} h={70}/>{name}
            </b>}
          </div>
          <div className="story-lines" aria-live="polite">
            <p key={line}>{line}</p>
            {/* Reserve space for the longest cue so the touch target stays still. */}
            {dialogue?.map(cue => <span key={cue.start} aria-hidden="true">{cue.line}</span>)}
          </div>
          {details}
        </div>
        <nav className="friday-nav" aria-label="ادامهٔ داستان">{children}</nav>
      </footer>
    </MenuCanvas>
  </section>;
}
