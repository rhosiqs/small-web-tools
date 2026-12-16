import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { controlClass } from './Field';

interface Hsv {
  h: number;
  s: number;
  v: number;
}

export function normaliseHex(text: string): string | null {
  const match = /^\s*#?([0-9a-f]{3}|[0-9a-f]{6})\s*$/i.exec(text);
  if (!match?.[1]) return null;
  const digits = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1];
  return `#${digits.toUpperCase()}`;
}

export function hexToHsv(hex: string): Hsv {
  const value = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((c) => c / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  let h = 0;
  if (delta) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
  }
  return { h: (h * 60 + 360) % 360, s: max ? delta / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return `#${[f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The site's own colour picker in a popover, replacing the browser's colour dialog: a
 * saturation/brightness area, a hue slider and a hex field. `trigger` draws the button face.
 */
export function ColourPicker({
  value,
  onChange,
  label,
  disabled,
  trigger,
  className,
  align = 'left',
}: {
  value: string;
  onChange: (hex: string) => void;
  label: string;
  disabled?: boolean;
  trigger: ReactNode;
  className?: string;
  align?: 'left' | 'right';
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [above, setAbove] = useState(false);
  const [shift, setShift] = useState(0);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(normaliseHex(value) ?? '#000000'));
  const [draft, setDraft] = useState(value);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const dialogId = useId();

  // Follow outside changes without losing the hue of greys (where hue is undefined).
  useEffect(() => {
    const hex = normaliseHex(value);
    if (!hex) return;
    setDraft(hex);
    setHsv((current) => (hsvToHex(current) === hex ? current : hexToHsv(hex)));
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const close = (event: globalThis.PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    area.current?.focus();
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const apply = (next: Hsv) => {
    setHsv(next);
    onChange(hsvToHex(next));
  };
  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    apply({
      h: hsv.h,
      s: clamp((event.clientX - box.left) / box.width),
      v: 1 - clamp((event.clientY - box.top) / box.height),
    });
  };
  const onAreaKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.1 : 0.02;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    apply({ h: hsv.h, s: clamp(hsv.s + move[0]), v: clamp(hsv.v + move[1]) });
  };
  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        // The name carries the value, so a trigger that shows the hex still matches its name.
        aria-label={`${label} ${value.toUpperCase()}`}
        title={label}
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-haspopup="dialog"
        onClick={() => {
          // Open upward when the panel (about 300 px) would run past the bottom of the window.
          const box = button.current?.getBoundingClientRect();
          if (box) {
            setAbove(window.innerHeight - box.bottom < 310 && box.top > 310);
            // Keep the 248 px panel inside the window, 8 px from either edge.
            const width = document.documentElement.clientWidth;
            const left = align === 'right' ? box.right - 248 : box.left;
            const fitted = Math.min(Math.max(left, 8), width - 8 - 248);
            setShift(fitted - left);
          }
          setOpen((now) => !now);
        }}
        className="block w-full cursor-pointer text-left disabled:cursor-not-allowed"
      >
        {trigger}
      </button>
      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label={label}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              button.current?.focus();
            }
          }}
          style={{ translate: `${shift}px 0` }}
          className={cn(
            'absolute z-40 flex w-[248px] flex-col gap-3 rounded-[14px] border border-bd bg-sf p-3 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)]',
            align === 'right' ? 'right-0' : 'left-0',
            above ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]',
          )}
        >
          <div
            ref={area}
            role="slider"
            tabIndex={0}
            aria-label={t('colourPicker.area')}
            aria-valuetext={t('colourPicker.areaValue', {
              s: Math.round(hsv.s * 100),
              v: Math.round(hsv.v * 100),
            })}
            aria-valuenow={Math.round(hsv.s * 100)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              fromPointer(event);
            }}
            onPointerMove={(event) => event.buttons === 1 && fromPointer(event)}
            onKeyDown={onAreaKey}
            className="relative h-[150px] w-full cursor-crosshair touch-none rounded-[10px] outline-none focus-visible:shadow-[0_0_0_3px_var(--acs)]"
            style={{
              background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})`,
            }}
          >
            <span
              className="pointer-events-none absolute size-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
              style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={359}
            value={Math.round(hsv.h)}
            aria-label={t('colourPicker.hue')}
            onChange={(event) => apply({ ...hsv, h: Number(event.target.value) })}
            className="hue-slider h-3 w-full"
          />
          <div className="flex items-center gap-2">
            <span className="size-9 shrink-0 rounded-[8px] border border-bd" style={{ background: value }} />
            <input
              value={draft}
              aria-label={t('colourPicker.hex')}
              aria-invalid={normaliseHex(draft) ? undefined : true}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => {
                setDraft(event.target.value);
                const hex = normaliseHex(event.target.value);
                if (hex) {
                  setHsv(hexToHsv(hex));
                  onChange(hex);
                }
              }}
              onBlur={() => setDraft(normaliseHex(draft) ?? value)}
              className={cn(controlClass, 'h-9 font-mono text-[14px] uppercase')}
            />
          </div>
        </div>
      )}
    </div>
  );
}
