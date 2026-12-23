/** Draws the timeline's ruler ticks and waveforms. */
import { rulerFor } from './timecode';
import type { View } from './view';
import type { Peaks } from './waveform';

/** Quiet recordings are enlarged to stay readable, but never so far that silence looks like sound. */
const MAX_GAIN = 8;

function prepare(canvas: HTMLCanvasElement, width: number, height: number) {
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  const style = getComputedStyle(canvas);
  return context && { context, scale, colour: (name: string) => style.getPropertyValue(name).trim() };
}

type Brush = NonNullable<ReturnType<typeof prepare>>;

/** One lane: peaks as pixel-thin columns with the average level inside them. */
function lane(
  { context, scale, colour }: Brush,
  peaks: Peaks | null,
  channels: number[],
  view: View,
  top: number,
  height: number,
) {
  const columns = context.canvas.width;
  const middle = Math.round(top + height / 2);
  const reach = (height / 2 - scale) * (peaks?.top ? Math.min(MAX_GAIN, 1 / peaks.top) : 0);
  const outer = new Path2D();
  const inner = new Path2D();
  const step = view.span / columns;
  for (let x = 0; peaks && x < columns; x += 1) {
    const from = view.start + x * step;
    const { min, max, rms } = peaks.column(channels, from, from + step);
    if (max === min) continue;
    outer.rect(x, middle - max * reach, 1, (max - min) * reach);
    const low = Math.max(min, -rms);
    const high = Math.min(max, rms);
    if (high > low) inner.rect(x, middle - high * reach, 1, (high - low) * reach);
  }
  context.fillStyle = colour('--cat-files-fg');
  context.globalAlpha = 0.5;
  context.fill(outer);
  context.globalAlpha = 1;
  context.fill(inner);
  if (peaks) context.fillRect(0, middle, columns, 1);
}

/** Ruler ticks on top, then one lane per channel. */
export function paintTimeline(
  canvas: HTMLCanvasElement,
  size: { width: number; height: number; ruler: number; gap: number },
  view: View,
  lanes: number,
  peaks: Peaks | null,
  fps: number | null,
) {
  const brush = prepare(canvas, size.width, size.height);
  if (!brush) return;
  const { context, scale, colour } = brush;
  const columns = canvas.width;
  const line = Math.max(1, Math.round(scale));
  const top = Math.round(size.ruler * scale);

  context.fillStyle = colour('--mu');
  const { major, divisions } = rulerFor(view.span, size.width, fps, size.gap);
  const minor = major / divisions;
  const end = view.start + view.span;
  for (let n = Math.ceil(view.start / minor - 1e-6); n * minor <= end + 1e-6; n += 1) {
    const x = Math.min(columns - line, Math.round(((n * minor - view.start) / view.span) * columns));
    const tall = Math.round((n % divisions ? 5 : size.ruler) * scale);
    context.globalAlpha = n % divisions ? 0.7 : 0.45;
    context.fillRect(x, top - tall, line, tall);
  }
  context.globalAlpha = 1;
  context.fillStyle = colour('--sf');
  context.fillRect(0, top, columns, canvas.height - top);

  const height = (canvas.height - top) / Math.max(1, lanes);
  for (let channel = 0; channel < lanes; channel += 1) {
    lane(brush, peaks, [channel], view, top + height * channel, height);
    if (channel && peaks) {
      context.fillStyle = colour('--bd2');
      context.fillRect(0, Math.round(top + height * channel), columns, line);
    }
  }
}

/** The whole file in one small lane, all channels together. */
export function paintOverview(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  duration: number,
  peaks: Peaks | null,
) {
  const brush = prepare(canvas, width, height);
  if (!brush || !peaks) return;
  lane(brush, peaks, [...peaks.channels.keys()], { start: 0, span: duration }, 0, canvas.height);
}
