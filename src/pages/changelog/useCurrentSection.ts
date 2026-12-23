import { useCallback, useEffect, useRef, useState } from 'react';

/** Input that means the reader is scrolling again, as opposed to the page jumping to a link. */
const READER_INPUT = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

/**
 * Which of the page's sections is being read, for highlighting its link. `ids` must be a constant.
 * `jumpTo` marks a section as current when its link is used: the last sections are too short to reach
 * the top of the window, so the scroll position alone would name another one.
 */
export function useCurrentSection(ids: readonly string[]) {
  const [picked, setPicked] = useState(() => ids.find((id) => window.location.hash === `#${id}`));
  const [reading, setReading] = useState(ids[0]);
  const readerInput = useRef(false);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      if (readerInput.current) setPicked(undefined);
      const { scrollHeight, clientHeight, scrollTop } = document.documentElement;
      const sections = ids.flatMap((id) => document.getElementById(id) ?? []);
      const first = sections[0];
      if (!first) return;
      // The line a section has to pass sits where a link would put it, just below the sticky bars.
      // Over the last screenful it slides to the bottom, so the final sections get their turn too.
      const top = Number.parseFloat(getComputedStyle(first).scrollMarginTop) + 8;
      const left = scrollHeight - clientHeight - scrollTop;
      const line = top + (clientHeight - top) * Math.max(0, 1 - left / clientHeight);
      const passed = sections.filter((section) => section.getBoundingClientRect().top <= line);
      setReading((passed.at(-1) ?? first).id);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(measure);
    };
    // Only noted here and acted on at the next scroll: a press on a link must not move the list under it.
    const noteInput = () => {
      readerInput.current = true;
    };
    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    for (const type of READER_INPUT) window.addEventListener(type, noteInput, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      for (const type of READER_INPUT) window.removeEventListener(type, noteInput);
    };
  }, [ids]);

  const jumpTo = useCallback((id: string) => {
    readerInput.current = false;
    setPicked(id);
  }, []);
  return { current: picked ?? reading, jumpTo };
}
