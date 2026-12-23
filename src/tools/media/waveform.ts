/** Reads a file's whole audio track into the peaks a waveform is drawn from. */
import { loadMediabunny, openInput } from './inspect';
import { audioSource } from './process';

/** Finer than the timeline has pixels on a high-density screen, so every column has its own peak. */
const BUCKETS = 4096;
/** 7.1 is the widest layout shown. */
const MAX_CHANNELS = 8;

/** Lowest, highest and average level of each channel in evenly spaced slices of the timeline. */
export class Peaks {
  readonly channels: { min: Float32Array; max: Float32Array; squares: Float64Array; count: Uint32Array }[];
  /** The loudest sample so far, 0–1. */
  top = 0;

  constructor(
    channels: number,
    readonly buckets: number,
    readonly framesPerBucket: number,
  ) {
    this.channels = Array.from({ length: channels }, () => ({
      min: new Float32Array(buckets),
      max: new Float32Array(buckets),
      squares: new Float64Array(buckets),
      count: new Uint32Array(buckets),
    }));
  }

  /** Adds samples of one channel; `first` is the position of the first one on the timeline, in frames. */
  add(channel: number, samples: Float32Array, first: number): void {
    const slot = this.channels[channel];
    if (!slot) return;
    let at = Math.max(0, -first);
    while (at < samples.length) {
      const bucket = Math.floor((first + at) / this.framesPerBucket);
      if (bucket >= this.buckets) return;
      const end = Math.min(
        samples.length,
        Math.max(at + 1, Math.ceil((bucket + 1) * this.framesPerBucket) - first),
      );
      let min = slot.min[bucket] as number;
      let max = slot.max[bucket] as number;
      let squares = 0;
      for (let i = at; i < end; i += 1) {
        const value = samples[i] as number;
        if (value < min) min = value;
        if (value > max) max = value;
        squares += value * value;
      }
      slot.min[bucket] = min;
      slot.max[bucket] = max;
      slot.squares[bucket] = (slot.squares[bucket] as number) + squares;
      slot.count[bucket] = (slot.count[bucket] as number) + end - at;
      this.top = Math.max(this.top, max, -min);
      at = end;
    }
  }

  /** The levels between two fractions of the timeline. */
  column(channel: number, from: number, to: number): { min: number; max: number; rms: number } {
    const slot = this.channels[channel];
    const first = Math.min(this.buckets - 1, Math.floor(from * this.buckets));
    const last = Math.min(this.buckets, Math.max(first + 1, Math.ceil(to * this.buckets)));
    let min = 0;
    let max = 0;
    let squares = 0;
    let count = 0;
    for (let bucket = first; slot && bucket < last; bucket += 1) {
      min = Math.min(min, slot.min[bucket] as number);
      max = Math.max(max, slot.max[bucket] as number);
      squares += slot.squares[bucket] as number;
      count += slot.count[bucket] as number;
    }
    return { min, max, rms: count ? Math.sqrt(squares / count) : 0 };
  }
}

const finished = new WeakMap<Blob, Peaks>();
const pause = () => new Promise((resolve) => setTimeout(resolve));

/**
 * Decodes the audio track from start to end. `onPeaks` gets the same object again as it fills, so
 * the waveform appears while a long file is still being read. Resolves with null when this browser
 * can't decode the audio.
 */
export async function readPeaks(
  file: Blob,
  duration: number,
  signal: AbortSignal,
  onPeaks: (peaks: Peaks) => void,
): Promise<Peaks | null> {
  const known = finished.get(file);
  if (known) return known;
  const source = await audioSource(file);
  if (!source || !(duration > 0) || signal.aborted) return null;
  const mb = await loadMediabunny();
  const input = await openInput(source);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    const frames = duration * (await track.getSampleRate());
    const buckets = Math.max(1, Math.min(BUCKETS, Math.ceil(frames)));
    const channels = Math.min(MAX_CHANNELS, await track.getNumberOfChannels());
    const peaks = new Peaks(channels, buckets, frames / buckets);
    let data = new Float32Array(0);
    let rested = performance.now();
    for await (const sample of new mb.AudioSampleSink(track).samples()) {
      if (signal.aborted) {
        sample.close();
        return null;
      }
      if (data.length !== sample.numberOfFrames) data = new Float32Array(sample.numberOfFrames);
      const first = Math.round(sample.timestamp * sample.sampleRate);
      for (let channel = 0; channel < Math.min(channels, sample.numberOfChannels); channel += 1) {
        sample.copyTo(data, { planeIndex: channel, format: 'f32-planar' });
        peaks.add(channel, data, first);
      }
      sample.close();
      // Uncompressed audio decodes without ever leaving this loop, so give the page a turn.
      if (performance.now() - rested > 24) {
        onPeaks(peaks);
        await pause();
        rested = performance.now();
      }
    }
    finished.set(file, peaks);
    return peaks;
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}
