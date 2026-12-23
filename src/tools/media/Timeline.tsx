import {
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui/Button';
import { Overview } from './Overview';
import { paintTimeline } from './paint';
import type { Player } from './player';
import { rulerFor, timecode } from './timecode';
import { clampView, closestSpan, contains, openingView, type View, zoomView } from './view';
import { type Peaks, readPeaks } from './waveform';

const RULER = 24;
/** Room for one timecode label and a little air. */
const LABEL_GAP = 96;
/** Dragging the playhead this close to an edge, or past it, scrolls the timeline. */
const EDGE = 12;

const laneHeight = (channels: number) => (channels <= 1 ? 112 : channels === 2 ? 72 : 28);

interface TimelineProps {
  player: Player;
  file: File;
  /** 0 when the file has no audio track. */
  channels: number;
}

/**
 * Transport buttons, ruler, waveform and overview. Drag on the ruler or waveform to move the
 * playhead; zoom with the buttons, + and −, or Ctrl and the wheel; scroll with the overview or the wheel.
 */
export function Timeline({ player, file, channels }: TimelineProps) {
  const { t } = useTranslation('media');
  const { duration, fps } = player;
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ from: number; resume: boolean; downX: number; x: number; moved: boolean } | null>(
    null,
  );
  const [width, setWidth] = useState(0);
  // Undefined while the sound is being read, null when this browser can't decode it.
  const [peaks, setPeaks] = useState<Peaks | null | undefined>(undefined);
  const [slow, setSlow] = useState(false);
  const silent = peaks === null;
  const lanes = silent ? 0 : Math.min(8, channels);
  const height = RULER + (lanes ? lanes * laneHeight(lanes) : 40);

  // Null until the person zooms or scrolls, so the opening scale can still follow the card's width.
  const [chosen, setChosen] = useState<View | null>(null);
  const view = useMemo(
    () => (chosen ? clampView(chosen, duration, width || 1) : openingView(duration, width || 1)),
    [chosen, duration, width],
  );
  // Pointer moves and playback need the newest view before the next render.
  const latest = useRef(view);
  latest.current = view;
  const show = useCallback(
    (next: View) => {
      latest.current = clampView(next, duration, track.current?.clientWidth || 1);
      setChosen(latest.current);
    },
    [duration],
  );
  const zoom = useCallback(
    (factor: number, anchor?: number) => {
      const now = latest.current;
      const middle = contains(now, player.time) ? player.time : now.start + now.span / 2;
      show(zoomView(now, factor, anchor ?? middle, duration, track.current?.clientWidth || 1));
    },
    [player, duration, show],
  );

  // The playhead moves up to once per screen refresh, so it is written straight to the page.
  const place = useCallback(() => {
    const { start, span } = latest.current;
    const code = timecode(player.time, fps);
    if (head.current) {
      head.current.style.left = `${((player.time - start) / span) * 100}%`;
      head.current.hidden = !contains(latest.current, player.time);
    }
    if (readout.current) readout.current.textContent = code;
    track.current?.setAttribute('aria-valuenow', player.time.toFixed(3));
    track.current?.setAttribute('aria-valuetext', code);
  }, [player, fps]);
  useEffect(() => {
    let time = player.time;
    let playing = player.playing;
    return player.subscribe(() => {
      const before = time;
      const started = player.playing && !playing;
      time = player.time;
      playing = player.playing;
      const now = latest.current;
      if ((time !== before || started) && !drag.current && !contains(now, time)) {
        // Playback turns the page at the edge, unless the person has scrolled elsewhere meanwhile.
        if (playing && (started || contains(now, before))) show({ ...now, start: time });
        else if (!playing) show({ ...now, start: time - now.span / 2 });
      }
      place();
    });
  }, [player, place, show]);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Before the browser paints, so ruler, waveform and playhead scroll as one.
  useLayoutEffect(() => {
    const draw = () => {
      const size = { width, height, ruler: RULER, gap: LABEL_GAP };
      if (canvas.current && width) paintTimeline(canvas.current, size, view, lanes, peaks ?? null, fps);
    };
    draw();
    place();
    const theme = new MutationObserver(draw);
    theme.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => theme.disconnect();
  }, [width, height, lanes, view, peaks, fps, place]);

  useEffect(() => {
    if (!channels) return;
    const abort = new AbortController();
    setPeaks(undefined);
    setSlow(false);
    // The waveform appears once, complete. Only a wait worth explaining gets a line of text.
    const timer = setTimeout(() => setSlow(true), 500);
    void readPeaks(file, duration, abort.signal).then((done) => {
      if (abort.signal.aborted) return;
      clearTimeout(timer);
      setPeaks(done);
    });
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [file, duration, channels]);

  // React listens for the wheel passively, which could not stop the page from zooming too.
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      const unit = event.deltaMode === 1 ? 16 : 1;
      const { start, span } = latest.current;
      const box = element.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const by = Math.min(50, Math.max(-50, event.deltaY * unit));
        zoom(Math.exp(by * 0.008), start + ((event.clientX - box.left) / box.width) * span);
        return;
      }
      const sideways = event.deltaX || (event.shiftKey ? event.deltaY : 0);
      if (span >= duration || Math.abs(sideways) < Math.abs(event.shiftKey ? 0 : event.deltaY)) return;
      if (!sideways) return;
      event.preventDefault();
      show({ start: start + ((sideways * unit) / box.width) * span, span });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [duration, show, zoom]);

  /** Puts the playhead under the pointer; held at an edge, the timeline scrolls along. */
  const scrub = (scrollFor: number) => {
    const box = track.current?.getBoundingClientRect();
    const now = drag.current;
    if (!box || !now) return;
    const x = now.x - box.left;
    const past = x < EDGE ? x - EDGE : Math.max(0, x - (box.width - EDGE));
    const { start, span } = latest.current;
    if (scrollFor && now.moved && past && span < duration)
      show({
        start: start + ((Math.max(-80, Math.min(80, past)) * 10 * scrollFor) / box.width) * span,
        span,
      });
    const seconds = latest.current.start + Math.min(1, Math.max(0, x / box.width)) * span;
    if (!scrollFor || Math.abs(seconds - player.time) > 1e-6) player.seek(seconds);
  };
  const loop = useRef(0);
  useEffect(() => () => cancelAnimationFrame(loop.current), []);
  const release = () => {
    cancelAnimationFrame(loop.current);
    const resume = drag.current?.resume;
    drag.current = null;
    if (resume) player.play();
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const x = event.clientX;
    drag.current = { from: player.time, resume: player.playing, downX: x, x, moved: false };
    player.pause();
    scrub(0);
    let before = performance.now();
    const tick = (now: number) => {
      scrub(Math.min(0.05, Math.max(0.001, (now - before) / 1000)));
      before = now;
      loop.current = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(loop.current);
    loop.current = requestAnimationFrame(tick);
  };
  const onPointerMove = (event: PointerEvent) => {
    const now = drag.current;
    if (!now || !event.isPrimary) return;
    now.x = event.clientX;
    if (Math.abs(now.x - now.downX) > 4) now.moved = true;
    scrub(0);
  };

  const onKey = (event: KeyboardEvent) => {
    const moves: Record<string, () => void> = {
      ArrowLeft: () => (event.shiftKey ? player.seek(player.time - 1) : player.step(-1)),
      ArrowRight: () => (event.shiftKey ? player.seek(player.time + 1) : player.step(1)),
      ArrowDown: () => player.seek(player.time - 1),
      ArrowUp: () => player.seek(player.time + 1),
      PageDown: () => player.seek(player.time - duration / 10),
      PageUp: () => player.seek(player.time + duration / 10),
      Home: () => player.seek(0),
      End: () => player.seek(duration),
      '+': () => zoom(0.5),
      '=': () => zoom(0.5),
      '-': () => zoom(2),
      ' ': () => player.toggle(),
    };
    const move = moves[event.key];
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    move();
  };

  const { major } = rulerFor(view.span, width, fps, LABEL_GAP);
  const labels: { seconds: number; left: number }[] = [];
  // A label starts at its mark; one that would run past the end is left out.
  for (let n = Math.ceil(view.start / major - 1e-6); width && n * major < view.start + view.span; n += 1) {
    const left = (n * major - view.start) / view.span;
    if (left * width + LABEL_GAP - 14 <= width) labels.push({ seconds: n * major, left });
  }
  const all = view.span >= duration;
  const note = !channels
    ? t('noAudioTrack')
    : silent
      ? t('noWaveform')
      : peaks === undefined && slow
        ? t('readingSound')
        : '';

  return (
    <div className="border-bd border-t">
      <Transport player={player} readout={readout} audible={channels > 0} />
      <div className="relative border-bd border-t bg-sf2 px-4">
        <div
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label={t('playhead')}
          aria-valuemin={0}
          aria-valuemax={Number(duration.toFixed(3))}
          aria-valuenow={0}
          className="relative cursor-ew-resize touch-pan-y select-none"
          style={{ height }}
          onKeyDown={onKey}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={() => {
            // The finger turned out to be scrolling the page.
            if (drag.current) player.seek(drag.current.from);
            release();
          }}
        >
          <canvas ref={canvas} className="absolute inset-0 size-full" />
          {labels.map(({ seconds, left }) => (
            <span
              key={seconds}
              aria-hidden="true"
              className="absolute top-0 pl-1 font-mono text-[11px] leading-[13px] text-mu"
              style={{ left: `${left * 100}%` }}
            >
              {timecode(seconds, fps)}
            </span>
          ))}
          <div ref={head} className="pointer-events-none absolute inset-y-0 left-0 w-0">
            <span className="absolute inset-y-0 -left-px w-[1.5px] bg-ac" />
            <svg
              viewBox="0 0 11 11"
              width={11}
              height={11}
              aria-hidden="true"
              className="absolute top-[13px] left-[-5.75px] fill-ac"
            >
              <path d="M0 0h11v5.5L5.5 11 0 5.5z" />
            </svg>
          </div>
        </div>
        {lanes > 1 &&
          // The order of surround channels differs between formats, so those are only numbered.
          Array.from({ length: lanes }, (_, lane) => (
            <span
              key={lane}
              title={lanes === 2 ? t(lane ? 'right' : 'left') : undefined}
              className="absolute left-0 flex w-4 items-center justify-center font-mono text-[11px] font-semibold text-tx2"
              style={{ top: RULER + lane * laneHeight(lanes), height: laneHeight(lanes) }}
            >
              {lanes === 2 ? 'LR'[lane] : lane + 1}
            </span>
          ))}
        {note && (
          <p
            className="pointer-events-none absolute inset-x-4 bottom-0 m-0 flex items-center justify-center text-center text-[13px] text-mu"
            style={{ top: RULER }}
          >
            {note}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1 border-bd border-t py-1 pr-3 pl-4">
        <Overview player={player} peaks={peaks ?? null} view={view} onView={show} />
        <IconButton
          icon="minus"
          size="sm"
          variant="ghost"
          label={t('zoomOut')}
          disabled={all}
          whyDisabled={t('allShown')}
          onClick={() => zoom(2)}
          className="ml-1"
        />
        <IconButton
          icon="plus"
          size="sm"
          variant="ghost"
          label={t('zoomIn')}
          disabled={view.span <= closestSpan(duration, width || 1) * 1.0001}
          whyDisabled={t('closest')}
          onClick={() => zoom(0.5)}
        />
        <IconButton
          icon="fitWidth"
          size="sm"
          variant="ghost"
          label={t('showAll')}
          disabled={all}
          whyDisabled={t('allShown')}
          onClick={() => show({ start: 0, span: duration })}
        />
      </div>
    </div>
  );
}

function Transport({
  player,
  readout,
  audible,
}: {
  player: Player;
  readout: Ref<HTMLSpanElement>;
  audible: boolean;
}) {
  const { t } = useTranslation('media');
  const playing = useSyncExternalStore(player.subscribe, () => player.playing);
  const muted = useSyncExternalStore(player.subscribe, () => player.muted);
  const playable = useSyncExternalStore(player.subscribe, () => player.playable);
  const framed = Boolean(player.fps);
  return (
    <div className="flex items-center gap-x-4 px-4 py-2">
      <p className="m-0 flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 font-mono">
        <span ref={readout} className="text-[19px] font-semibold text-ac tabular-nums" />
        <span className="text-[13px] text-mu">/ {timecode(player.duration, player.fps)}</span>
      </p>
      <div className="flex items-center gap-1">
        <IconButton
          icon="stepBack"
          size="sm"
          variant="ghost"
          label={t(framed ? 'previousFrame' : 'back')}
          onClick={() => player.step(-1)}
        />
        <IconButton
          icon={playing ? 'pause' : 'play'}
          size="sm"
          variant="primary"
          label={t(playing ? 'pause' : 'play')}
          disabled={!playable}
          whyDisabled={t('cantPlay')}
          onClick={() => player.toggle()}
        />
        <IconButton
          icon="stepForward"
          size="sm"
          variant="ghost"
          label={t(framed ? 'nextFrame' : 'forward')}
          onClick={() => player.step(1)}
        />
        {audible && playable && (
          <IconButton
            icon={muted ? 'mute' : 'volume'}
            size="sm"
            variant="ghost"
            label={t(muted ? 'unmute' : 'mute')}
            onClick={() => player.toggleMuted()}
          />
        )}
      </div>
    </div>
  );
}
