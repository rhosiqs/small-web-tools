/** Reads a file's whole audio track into the peaks a waveform is drawn from. */
import { loadMediabunny, openInput } from './inspect';
import { audioSource } from './process';

/** Slices per second: one per pixel at the closest zoom. */
const DETAIL = 750;
/** A clip of a few seconds gets finer slices, so it is sharp across a wide, high-density screen. */
const LEAST_BUCKETS = 4096;
/** All channels together, at 6 bytes each: 1.5 hours of stereo in full detail, coarser beyond that. */
const MOST_BUCKETS = 8_000_000;
/** 7.1 is the widest layout shown. */
const MAX_CHANNELS = 8;

const FULL = 32_767;

/** Whole samples per slice for a track of this length. */
export function sliceSize(frames: number, sampleRate: number, channels: number): number {
  const wanted = Math.min(sampleRate / DETAIL, frames / LEAST_BUCKETS);
  return Math.max(1, Math.floor(wanted), Math.ceil((frames * channels) / MOST_BUCKETS));
}

/** Lowest, highest and average level of each channel in evenly spaced slices of the track. */
export class Peaks {
  readonly channels: { min: Int16Array; max: Int16Array; rms: Uint16Array }[];
  /** The loudest sample, 0–1. */
  top = 0;
  private readonly buckets: number;
  /** Squares of the slice each channel is in the middle of, as audio arrives in pieces of any size. */
  private readonly open: { bucket: number; squares: number }[];

  constructor(
    channels: number,
    frames: number,
    readonly sampleRate: number,
    readonly slice: number,
  ) {
    this.buckets = Math.max(1, Math.ceil(frames / slice));
    this.channels = Array.from({ length: channels }, () => ({
      min: new Int16Array(this.buckets),
      max: new Int16Array(this.buckets),
      rms: new Uint16Array(this.buckets),
    }));
    this.open = this.channels.map(() => ({ bucket: -1, squares: 0 }));
  }

  /** Adds samples of one channel, in playing order; `first` is the position of the first one, in frames. */
  add(channel: number, samples: Float32Array, first: number): void {
    const slot = this.channels[channel];
    const open = this.open[channel];
    if (!slot || !open) return;
    let at = Math.max(0, -first);
    while (at < samples.length) {
      const bucket = Math.floor((first + at) / this.slice);
      if (bucket >= this.buckets) return;
      const end = Math.min(samples.length, (bucket + 1) * this.slice - first);
      if (bucket !== open.bucket) {
        open.bucket = bucket;
        open.squares = 0;
      }
      let min = 0;
      let max = 0;
      for (let i = at; i < end; i += 1) {
        const value = samples[i] as number;
        if (value < min) min = value;
        if (value > max) max = value;
        open.squares += value * value;
      }
      // Decoded sound can go a little past full scale; storage stops there.
      slot.min[bucket] = Math.min(slot.min[bucket] as number, Math.round(Math.max(-1, min) * FULL));
      slot.max[bucket] = Math.max(slot.max[bucket] as number, Math.round(Math.min(1, max) * FULL));
      slot.rms[bucket] = Math.round(Math.min(1, Math.sqrt(open.squares / this.slice)) * FULL);
      this.top = Math.min(1, Math.max(this.top, max, -min));
      at = end;
    }
  }

  /** The levels between two times in seconds, over all the channels given. */
  column(channels: number[], from: number, to: number): { min: number; max: number; rms: number } {
    const scale = this.sampleRate / this.slice;
    const first = Math.max(0, Math.floor(from * scale + 1e-6));
    const last = Math.min(this.buckets, Math.max(first + 1, Math.floor(to * scale + 1e-6)));
    let min = 0;
    let max = 0;
    let squares = 0;
    for (const channel of channels) {
      const slot = this.channels[channel];
      for (let bucket = first; slot && bucket < last; bucket += 1) {
        const low = slot.min[bucket] as number;
        const high = slot.max[bucket] as number;
        const level = slot.rms[bucket] as number;
        if (low < min) min = low;
        if (high > max) max = high;
        squares += level * level;
      }
    }
    const count = (last - first) * channels.length;
    return { min: min / FULL, max: max / FULL, rms: count > 0 ? Math.sqrt(squares / count) / FULL : 0 };
  }
}

const finished = new WeakMap<Blob, Peaks>();
const pause = () => new Promise((resolve) => setTimeout(resolve));

/** Decodes the audio track from start to end. Null when this browser can't, or when aborted. */
export async function readPeaks(file: Blob, duration: number, signal: AbortSignal): Promise<Peaks | null> {
  const known = finished.get(file);
  if (known) return known;
  const source = await audioSource(file);
  if (!source || !(duration > 0) || signal.aborted) return null;
  const mb = await loadMediabunny();
  const input = await openInput(source);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    let peaks: Peaks | null = null;
    let data = new Float32Array(0);
    let rested = performance.now();
    for await (const sample of new mb.AudioSampleSink(track).samples()) {
      if (signal.aborted) {
        sample.close();
        return null;
      }
      if (data.length !== sample.numberOfFrames) data = new Float32Array(sample.numberOfFrames);
      if (!peaks) {
        // From the decoded sound: HE-AAC files can name half the rate and channels they really have.
        const channels = Math.min(MAX_CHANNELS, sample.numberOfChannels);
        const frames = duration * sample.sampleRate;
        const slice = sliceSize(frames, sample.sampleRate, channels);
        peaks = new Peaks(channels, frames, sample.sampleRate, slice);
      }
      const first = Math.round(sample.timestamp * peaks.sampleRate);
      const channels = Math.min(peaks.channels.length, sample.numberOfChannels);
      for (let channel = 0; channel < channels; channel += 1) {
        sample.copyTo(data, { planeIndex: channel, format: 'f32-planar' });
        peaks.add(channel, data, first);
      }
      sample.close();
      // Uncompressed audio decodes without ever leaving this loop, so give the page a turn.
      if (performance.now() - rested > 24) {
        await pause();
        rested = performance.now();
      }
    }
    if (peaks) finished.set(file, peaks);
    return peaks;
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}
