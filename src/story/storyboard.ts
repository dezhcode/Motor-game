export interface StoryboardCue {
  start: number;
  end: number;
  speaker: 'arash' | 'raha';
  line: string;
}

export interface StoryboardPanel {
  file: string;
  audioFile?: string;
  title: string;
  start: number;
  dialogue: readonly StoryboardCue[];
}
