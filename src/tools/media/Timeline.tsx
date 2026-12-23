import {
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui/Button';
import type { Player } from './player';
import { rulerFor, timecode } from './timecode';
import { type Peaks, readPeaks } from './waveform';

const RULER = 24;
/** Room for one timecode label and a little air. */
const LABEL_GAP = 96;
/** Quiet recordings are enlarged to stay readable, but never so far that silence looks like sound. */
const MAX_GAIN = 8;

const laneHeight = (channels: number) => (channels <= 1 ? 112 : channels === 2 ? 72 : 28);

interface TimelineProps {
  player: Player;
  file: File;
  /** 0 when the file has no audio track. */
  channels: number;
}

/** Transport buttons, ruler and waveform. Drag anywhere on the ruler or waveform to move the playhead. */
export function Timeline({ player, file, channels }: TimelineProps) {
  const { t } = useTranslation('media');
  const { duration, fps } = player;
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ from: number; resume: boolean } | null>(null);
  const [width, setWidth] = useState(0);
  const [silent, setSilent] = useState(false);
  const lanes = silent ? 0 : Math.min(8, channels);
  const height = RULER + (lanes ? lanes * laneHeight(lanes) : 40);

  // The playhead moves up to once per screen refresh, so it is written straight to the page.
  useEffect(() => {
    const show = () => {
      const code = timecode(player.time, fps);
      if (head.current) head.current.style.left = `${(player.time / duration) * 100}%`;
      if (readout.current) readout.current.textContent = code;
      track.current?.setAttribute('aria-valuenow', player.time.toFixed(3));
      track.current?.setAttribute('aria-valuetext', code);
    };
    show();
    return player.subscribe(show);
  }, [player, duration, fps]);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Decoding fills `peaks` in place; `draw` paints whatever is there.
  const peaks = useRef<Peaks | null>(null);
  const draw = useRef(() => {});
  useEffect(() => {
    draw.current = () => {
      if (canvas.current && width) paint(canvas.current, width, height, lanes, peaks.current, duration, fps);
    };
    draw.current();
    const theme = new MutationObserver(() => draw.current());
    theme.observe(document.documentElement, { attributeFilter: ['class'] });
    return () => theme.disconnect();
  }, [width, height, lanes, duration, fps]);

  useEffect(() => {
    const abort = new AbortController();
    let frame = 0;
    const show = (now: Peaks | null) => {
      peaks.current = now;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => draw.current());
    };
    show(null);
    setSilent(false);
    if (channels)
      void readPeaks(file, duration, abort.signal, show).then((done) => {
        if (abort.signal.aborted) return;
        show(done);
        setSilent(!done);
      });
    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
    };
  }, [file, duration, channels]);

  const seekTo = (event: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (box) player.seek(((event.clientX - box.left) / box.width) * duration);
  };
  const release = () => {
    if (drag.current?.resume) player.play();
    drag.current = null;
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
      ' ': () => player.toggle(),
    };
    const move = moves[event.key];
    if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    move();
  };

  const { major } = rulerFor(duration, width, fps, LABEL_GAP);
  const labels: number[] = [];
  // A label starts at its mark; one that would run past the end is left out.
  for (let n = 0; width && n * major < duration; n += 1)
    if (((n * major) / duration) * width + LABEL_GAP - 14 <= width) labels.push(n * major);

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
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { from: player.time, resume: player.playing };
            player.pause();
            seekTo(event);
          }}
          onPointerMove={(event) => drag.current && seekTo(event)}
          onPointerUp={release}
          onPointerCancel={() => {
            // The finger turned out to be scrolling the page.
            if (drag.current) player.seek(drag.current.from);
            release();
          }}
        >
          <canvas ref={canvas} className="absolute inset-0 size-full" />
          {labels.map((seconds) => (
            <span
              key={seconds}
              aria-hidden="true"
              className="absolute top-0 pl-1 font-mono text-[11px] leading-[13px] text-mu"
              style={{ left: `${(seconds / duration) * 100}%` }}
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
        {(silent || !channels) && (
          <p
            className="pointer-events-none absolute inset-x-4 bottom-0 m-0 flex items-center justify-center text-center text-[13px] text-mu"
            style={{ top: RULER }}
          >
            {t(channels ? 'noWaveform' : 'noAudioTrack')}
          </p>
        )}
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

/** Ruler ticks, then one lane per channel: peaks as thin columns with the average level inside them. */
function paint(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  lanes: number,
  peaks: Peaks | null,
  duration: number,
  fps: number | null,
) {
  const scale = window.devicePixelRatio || 1;
  const columns = Math.round(width * scale);
  canvas.width = columns;
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return;
  const style = getComputedStyle(canvas);
  const colour = (name: string) => style.getPropertyValue(name).trim();
  const line = Math.max(1, Math.round(scale));
  const top = Math.round(RULER * scale);

  context.fillStyle = colour('--mu');
  const { major, divisions } = rulerFor(duration, width, fps, LABEL_GAP);
  const minor = major / divisions;
  for (let n = 0; n * minor <= duration; n += 1) {
    const x = Math.min(columns - line, Math.round(((n * minor) / duration) * columns));
    const size = Math.round((n % divisions ? 5 : RULER) * scale);
    context.globalAlpha = n % divisions ? 0.7 : 0.45;
    context.fillRect(x, top - size, line, size);
  }
  context.globalAlpha = 1;
  context.fillStyle = colour('--sf');
  context.fillRect(0, top, columns, canvas.height - top);
  if (!lanes) return;

  const lane = (canvas.height - top) / lanes;
  const gain = peaks?.top ? Math.min(MAX_GAIN, 1 / peaks.top) : 0;
  for (let channel = 0; channel < lanes; channel += 1) {
    const middle = Math.round(top + lane * (channel + 0.5));
    const reach = (lane / 2 - 2 * scale) * gain;
    const outer = new Path2D();
    const inner = new Path2D();
    for (let x = 0; peaks && x < columns; x += 1) {
      const { min, max, rms } = peaks.column(channel, x / columns, (x + 1) / columns);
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
    context.fillRect(0, middle, columns, 1);
    if (channel) {
      context.fillStyle = colour('--bd2');
      context.fillRect(0, Math.round(top + lane * channel), columns, line);
    }
  }
}
