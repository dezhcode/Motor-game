import React from "react";
import { BitmapIcon } from "./BitmapArtwork";

export const TimerStopwatchArt: React.FC = () => (
  <BitmapIcon kind="time" className="hud-badge-svg" />
);
export const ProgressRiderMarkerArt: React.FC = () => (
  <BitmapIcon kind="garage" className="progress-rider-svg" />
);
export const FinishFlagMiniArt: React.FC = () => (
  <BitmapIcon kind="flag" className="progress-flag-svg" />
);
export type HudActionKind =
  "sound" | "haptics" | "restart" | "pause" | "settings";
export const HudActionIconArt = React.memo(
  ({ kind, active = true }: { kind: HudActionKind; active?: boolean }) => (
    <BitmapIcon
      kind={
        kind === "sound"
          ? active
            ? "sound-on"
            : "sound-off"
          : kind === "haptics"
            ? active
              ? "haptics-on"
              : "haptics-off"
            : kind
      }
      className="hud-action-svg"
    />
  ),
);

const raceActionPaths = {
  sound: "M3.5 9.5h4l5-4v13l-5-4h-4z",
  haptics: "M10 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  restart: "M5 10a7.5 7.5 0 1 1 .8 6M5 4v6h6",
  pause: "M8 5v14m8-14v14",
  play: "m8 5 11 7-11 7z",
  settings: "m9.5 4-.7 2.1-2 .8-2.1-.9-1.4 2.5L5 10v2l-1.7 1.5 1.4 2.5 2.1-.9 2 .8.7 2.1h3l.7-2.1 2-.8 2.1.9 1.4-2.5-1.7-1.5v-2l1.7-1.5L17.3 6l-2.1.9-2-.8-.7-2.1z M13.5 11a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
} as const;

export function RaceActionIcon({ kind, active = true }: { kind: keyof typeof raceActionPaths; active?: boolean }) {
  return (
    <svg className="race-action-icon" viewBox="0 0 24 24" aria-hidden="true"
      fill={kind === "play" ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth={kind === "pause" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={raceActionPaths[kind]} />
      {active && kind === "sound" && <path d="M16 9a4.5 4.5 0 0 1 0 6m2.35-8a7 7 0 0 1 0 10" />}
      {active && kind === "haptics" && <path d="m5 8-2 2 2 2-2 2 2 2m14-8 2 2-2 2 2 2-2 2" />}
      {!active && <path d="m4 4 16 16" />}
    </svg>
  );
}
export const KavirLogoCrestArt: React.FC = () => (
  <img
    className="logo-crest-svg"
    src={new URL("./assets/art/home/logo.webp", document.baseURI).href}
    alt="کویرسوار"
  />
);
export const OverlayBadgeArt: React.FC<{
  kind: "pause" | "crash" | "victory";
  stars?: number;
}> = ({ kind, stars = 3 }) => (
  <div className={`bitmap-overlay-badge ${kind}`}>
    <BitmapIcon
      kind={kind === "victory" ? "trophy" : kind}
      className="overlay-badge-svg"
    />
    {kind === "victory" && (
      <div className="bitmap-victory-stars" aria-label={`${stars} ستاره`}>
        {[1, 2, 3].map((i) => (
          <BitmapIcon key={i} kind={i <= stars ? "star" : "star-empty"} />
        ))}
      </div>
    )}
  </div>
);
export const ActionBtnIconArt: React.FC<{
  kind: "play" | "replay" | "resume" | "settings";
}> = ({ kind }) => (
  <BitmapIcon
    kind={kind === "replay" ? "restart" : kind === "resume" ? "play" : kind}
    className="btn-icon-svg"
  />
);
