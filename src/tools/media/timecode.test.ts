import { describe, expect, it } from 'vitest';
import { rulerFor, stepFrames, timecode } from './timecode';

describe('timecode', () => {
  it('counts frames inside each second', () => {
    expect(timecode(0, 30)).toBe('00:00:00:00');
    expect(timecode(12 + 8 / 30, 30)).toBe('00:00:12:08');
    expect(timecode(3725.5, 25)).toBe('01:02:05:12');
    expect(timecode(0.999, 60)).toBe('00:00:00:59');
    expect(timecode(0.1 + 0.2, 10)).toBe('00:00:00:03');
  });

  it('shows milliseconds without a frame rate', () => {
    expect(timecode(65.0429, null)).toBe('00:01:05.042');
    expect(timecode(1.9999999, null)).toBe('00:00:02.000');
    expect(timecode(Number.NaN, null)).toBe('00:00:00.000');
  });

  it.each([24, 25, 30, 60, 30_000 / 1001, 24_000 / 1001])('steps one frame at a time at %f fps', (fps) => {
    let time = 0;
    for (let frame = 1; frame <= 500; frame += 1) {
      time = stepFrames(time, 1, fps);
      expect(Math.floor(time * fps)).toBe(frame);
    }
    for (let frame = 499; frame >= 0; frame -= 1) {
      time = stepFrames(time, -1, fps);
      expect(Math.floor(time * fps)).toBe(frame);
    }
    expect(stepFrames(time, -1, fps)).toBe(0.5 / fps);
  });
});

describe('ruler', () => {
  it('keeps labels apart and on round times', () => {
    for (const duration of [0.4, 3, 40, 167, 2400, 9000, 90_000, 1_000_000])
      for (const width of [300, 820])
        for (const fps of [null, 25, 30_000 / 1001]) {
          const { major, divisions } = rulerFor(duration, width, fps, 96);
          expect((major / duration) * width).toBeGreaterThanOrEqual(96 - 1e-6);
          expect(divisions).toBeGreaterThanOrEqual(1);
        }
    expect(rulerFor(40, 820, 30, 96).major).toBe(5);
    expect(rulerFor(2400, 820, 30, 96).major).toBe(300);
    expect(rulerFor(1, 820, 30, 96).major).toBeCloseTo(5 / 30);
  });
});
