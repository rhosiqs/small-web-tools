import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { paintOverview } from './paint';
import type { Player } from './player';
import { type View, windowOf } from './view';
import type { Peaks } from './waveform';

const HEIGHT = 28;
/** Smallest window, in pixels, that can still be grabbed. */
const LEAST = 16;

interface OverviewProps {
  player: Player;
  peaks: Peaks | null;
  view: View;
  onView: (view: View) => void;
}

/**
 * The whole file in one strip, with a window over the part the timeline shows. Dragging the window
 * scrolls the timeline. Keyboards don't need it: there the timeline follows the playhead.
 */
export function Overview({ player, peaks, view, onView }: OverviewProps) {
  const { duration } = player;
  const strip = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLSpanElement>(null);
  /** Where inside the window it was grabbed, as a fraction of the strip. */
  const grab = useRef<number | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const draw = () =>
      canvas.current && width && paintOverview(canvas.current, width, HEIGHT, duration, peaks);
    draw();
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => theme.disconnect();
  }, [width, duration, peaks]);
  useEffect(() => {
    const place = () => {
      if (head.current) head.current.style.left = `${(player.time / duration) * 100}%`;
    };
    place();
    return player.subscribe(place);
  }, [player, duration]);

  const { left, size } = windowOf(view, duration, LEAST / Math.max(LEAST, width));
  const at = (event: PointerEvent) => {
    const box = strip.current?.getBoundingClientRect();
    return box ? (event.clientX - box.left) / box.width : 0;
  };
  const scroll = (event: PointerEvent) => {
    if (grab.current === null || size >= 1) return;
    onView({ start: ((at(event) - grab.current) / (1 - size)) * (duration - view.span), span: view.span });
  };
  return (
    <div
      ref={strip}
      aria-hidden="true"
      data-overview=""
      className="relative min-w-0 flex-1 cursor-grab touch-none overflow-hidden bg-sf2 select-none active:cursor-grabbing"
      style={{ height: HEIGHT }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const inside = at(event) - left;
        // Outside the window, it jumps to the pointer first.
        grab.current = inside >= 0 && inside <= size ? inside : size / 2;
        scroll(event);
      }}
      onPointerMove={scroll}
      onPointerUp={() => {
        grab.current = null;
      }}
      onPointerCancel={() => {
        grab.current = null;
      }}
    >
      <canvas ref={canvas} className="absolute inset-0 size-full opacity-60" />
      <span
        className="absolute inset-y-0 border-2 border-tx bg-tx/10"
        style={{ left: `${left * 100}%`, width: `${size * 100}%` }}
      />
      <span ref={head} className="absolute inset-y-0 -ml-px w-[1.5px] bg-ac" />
    </div>
  );
}
