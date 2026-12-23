/** Timecodes and ruler marks for the timeline. */

const pad = (value: number, digits = 2) => String(value).padStart(digits, '0');

/**
 * With a frame rate, "HH:MM:SS:FF" as in editing software; without one (audio), "HH:MM:SS.mmm".
 * Hours to seconds are real time, so they always match the file's duration; FF counts the frames
 * inside that second.
 */
export function timecode(seconds: number, fps: number | null): string {
  // Rounded to microseconds, so 0.1 + 0.2 style errors never show the frame before.
  const micros = Math.round(Math.max(0, Number.isFinite(seconds) ? seconds : 0) * 1e6);
  const whole = Math.floor(micros / 1e6);
  const rest = (micros % 1e6) / 1e6;
  const head = `${pad(Math.floor(whole / 3600))}:${pad(Math.floor(whole / 60) % 60)}:${pad(whole % 60)}`;
  return fps ? `${head}:${pad(Math.floor(rest * fps + 1e-3))}` : `${head}.${pad(Math.floor(rest * 1000), 3)}`;
}

/** The middle of the frame `count` frames away: a seek there can't land on its neighbour. */
export function stepFrames(seconds: number, count: number, fps: number): number {
  return (Math.max(0, Math.floor(seconds * fps + 1e-3) + count) + 0.5) / fps;
}

export interface Ruler {
  /** Seconds between labelled marks. */
  major: number;
  /** Equal parts each labelled one is divided into. */
  divisions: number;
}

const FRAMES: [number, number][] = [
  [1, 1],
  [2, 2],
  [5, 5],
  [10, 5],
  [15, 3],
];
const FRACTIONS: [number, number][] = [
  [0.01, 5],
  [0.02, 4],
  [0.05, 5],
  [0.1, 5],
  [0.2, 4],
  [0.5, 5],
];
const SECONDS: [number, number][] = [
  [1, 5],
  [2, 4],
  [5, 5],
  [10, 5],
  [15, 3],
  [30, 3],
  [60, 6],
  [120, 4],
  [300, 5],
  [600, 5],
  [900, 3],
  [1800, 3],
  [3600, 6],
  [7200, 4],
  [18_000, 5],
  [36_000, 5],
];

/** Labelled marks at least `gap` pixels apart, on whole frames, seconds, minutes or hours. */
export function rulerFor(duration: number, width: number, fps: number | null, gap: number): Ruler {
  const least = (duration / Math.max(1, width)) * gap;
  const small = fps
    ? FRAMES.filter(([frames]) => frames < fps).map(([frames, parts]): [number, number] => [
        frames / fps,
        parts,
      ])
    : FRACTIONS;
  const [major, divisions] = [...small, ...SECONDS].find(([step]) => step >= least) ?? [
    Math.ceil(least / 36_000) * 36_000,
    5,
  ];
  return { major, divisions };
}
