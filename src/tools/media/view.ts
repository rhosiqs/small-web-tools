/** Which part of the file the timeline shows, in seconds. */
export interface View {
  start: number;
  span: number;
}

/** A long file opens at this scale instead of squeezed into the card; the overview shows the rest. */
const OPENING_SCALE = 12;
/** Closest zoom, in pixels per second: about 25 pixels per frame at 30 fps, and as fine as the peaks. */
const CLOSEST_SCALE = 750;

export const closestSpan = (duration: number, width: number) => Math.min(duration, width / CLOSEST_SCALE);

/** Keeps a view inside the file and between the closest zoom and the whole file. */
export function clampView({ start, span }: View, duration: number, width: number): View {
  const kept = Math.min(duration, Math.max(closestSpan(duration, width), span));
  return { start: Math.min(duration - kept, Math.max(0, start)), span: kept };
}

export const openingView = (duration: number, width: number): View =>
  clampView({ start: 0, span: width / OPENING_SCALE }, duration, width);

/** Shows `factor` times as much, with `anchor` (in seconds) staying where it is on screen. */
export function zoomView(view: View, factor: number, anchor: number, duration: number, width: number): View {
  const { span } = clampView({ start: 0, span: view.span * factor }, duration, width);
  return clampView({ start: anchor - ((anchor - view.start) / view.span) * span, span }, duration, width);
}

export const contains = ({ start, span }: View, seconds: number) =>
  seconds >= start && seconds <= start + span;

/** The overview's window: like a scrollbar thumb, never too small to grab. Fractions of its width. */
export function windowOf({ start, span }: View, duration: number, least: number) {
  const size = Math.min(1, Math.max(least, span / duration));
  const room = duration - span;
  return { left: room > 0 ? (start / room) * (1 - size) : 0, size };
}
