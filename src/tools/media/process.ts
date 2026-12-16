/** Re-muxes media with Mediabunny: tag removal, audio extraction and silent video. */
import type { Conversion, ConversionOptions, Input, InputFormat, OutputFormat } from 'mediabunny';
import { loadMediabunny, openInput } from './inspect';

export type AudioChoice = 'original' | 'mp3' | 'wav';

export interface Job {
  /** Resolves with the new file, or null when cancelled. */
  done: Promise<{ blob: Blob; extension: string } | null>;
  cancel: () => void;
}

type Mediabunny = Awaited<ReturnType<typeof loadMediabunny>>;

/** The output format and file extension that keeps the input's container. */
function sameContainer(mb: Mediabunny, format: InputFormat): [OutputFormat, string] | null {
  if (format instanceof mb.QuickTimeInputFormat)
    return [new mb.MovOutputFormat({ fastStart: 'in-memory' }), 'mov'];
  if (format instanceof mb.Mp4InputFormat) return [new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), 'mp4'];
  if (format instanceof mb.WebMInputFormat) return [new mb.WebMOutputFormat(), 'webm'];
  if (format instanceof mb.MatroskaInputFormat) return [new mb.MkvOutputFormat(), 'mkv'];
  if (format instanceof mb.Mp3InputFormat) return [new mb.Mp3OutputFormat(), 'mp3'];
  if (format instanceof mb.WaveInputFormat) return [new mb.WavOutputFormat(), 'wav'];
  if (format instanceof mb.FlacInputFormat) return [new mb.FlacOutputFormat(), 'flac'];
  if (format instanceof mb.OggInputFormat) return [new mb.OggOutputFormat(), 'ogg'];
  if (format instanceof mb.AdtsInputFormat) return [new mb.AdtsOutputFormat(), 'aac'];
  return null;
}

/** Container for an audio track copied as it is. */
function audioContainer(mb: Mediabunny, codec: string | null): [OutputFormat, string] {
  switch (codec) {
    case 'mp3':
      return [new mb.Mp3OutputFormat(), 'mp3'];
    case 'opus':
      return [new mb.OggOutputFormat(), 'opus'];
    case 'vorbis':
      return [new mb.OggOutputFormat(), 'ogg'];
    case 'flac':
      return [new mb.FlacOutputFormat(), 'flac'];
    default:
      if (codec?.startsWith('pcm')) return [new mb.WavOutputFormat(), 'wav'];
      return [new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), 'm4a'];
  }
}

export class UnsupportedMedia extends Error {}

/** A finished job, for work done in one step without Mediabunny (AVI). */
function settled(work: Promise<{ blob: Blob; extension: string }>): Job {
  let cancelled = false;
  return {
    done: work
      .then((result) => (cancelled ? null : result))
      .catch((error: unknown) => {
        if (cancelled) return null;
        throw error instanceof Error && error.name === 'AviUnsupported'
          ? new UnsupportedMedia(error.message)
          : error;
      }),
    cancel: () => {
      cancelled = true;
    },
  };
}

const loadAvi = () => import('./avi');

async function run(
  file: Blob,
  build: (
    mb: Mediabunny,
    input: Input,
  ) => Promise<{
    format: OutputFormat;
    extension: string;
    options: Omit<ConversionOptions, 'input' | 'output'>;
  }>,
  onProgress: (value: number) => void,
): Promise<Job> {
  const mb = await loadMediabunny();
  const input = await openInput(file);
  const { format, extension, options } = await build(mb, input);
  const target = new mb.BufferTarget();
  const output = new mb.Output({ format, target });
  let conversion: Conversion;
  try {
    conversion = await mb.Conversion.init({ input, output, showWarnings: false, ...options });
  } catch (error) {
    input.dispose();
    throw error;
  }
  if (!conversion.isValid) {
    input.dispose();
    throw new UnsupportedMedia(conversion.discardedTracks.map((track) => track.reason).join(', '));
  }
  conversion.onProgress = (value) => onProgress(value);
  let cancelled = false;
  const done = (async () => {
    try {
      await conversion.execute();
      const buffer = target.buffer;
      if (!buffer) return null;
      return { blob: new Blob([buffer], { type: format.mimeType }), extension };
    } catch (error) {
      if (cancelled || error instanceof mb.ConversionCanceledError) return null;
      throw error;
    } finally {
      input.dispose();
    }
  })();
  return {
    done,
    cancel: () => {
      cancelled = true;
      void conversion.cancel();
    },
  };
}

/** Copies every stream into the same container with no descriptive tags. */
export async function removeTags(file: Blob, onProgress: (value: number) => void): Promise<Job> {
  const avi = await loadAvi();
  if (await avi.isAvi(file))
    return settled(avi.removeAviTags(file).then((blob) => ({ blob, extension: 'avi' })));
  return run(
    file,
    async (mb, input) => {
      const same = sameContainer(mb, await input.getFormat());
      if (!same) throw new UnsupportedMedia('container');
      return { format: same[0], extension: same[1], options: { tags: { creationTime: null } } };
    },
    onProgress,
  );
}

export async function extractAudio(
  file: Blob,
  choice: AudioChoice,
  onProgress: (value: number) => void,
): Promise<Job> {
  const avi = await loadAvi();
  if (await avi.isAvi(file)) {
    // Copy the audio out of the AVI first; MP3 or WAV conversion then runs on that file.
    const copied = avi.extractAviAudio(file, (value) =>
      onProgress(choice === 'original' ? value : value / 2),
    );
    if (choice === 'original') return settled(copied);
    let inner: Job | null = null;
    let cancelled = false;
    return {
      done: copied
        .then(async ({ blob }) => {
          if (cancelled) return null;
          inner = await extractAudio(blob, choice, (value) => onProgress(0.5 + value / 2));
          return inner.done;
        })
        .catch((error: unknown) => {
          throw error instanceof Error && error.name === 'AviUnsupported'
            ? new UnsupportedMedia(error.message)
            : error;
        }),
      cancel: () => {
        cancelled = true;
        inner?.cancel();
      },
    };
  }
  return run(
    file,
    async (mb, input) => {
      const track = await input.getPrimaryAudioTrack();
      if (!track) throw new UnsupportedMedia('no audio');
      if (choice === 'mp3') {
        if (!(await mb.canEncodeAudio('mp3'))) {
          const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder');
          registerMp3Encoder();
        }
        return {
          format: new mb.Mp3OutputFormat(),
          extension: 'mp3',
          options: { video: { discard: true }, audio: { codec: 'mp3', bitrate: 192_000 } },
        };
      }
      if (choice === 'wav') {
        return {
          format: new mb.WavOutputFormat(),
          extension: 'wav',
          options: { video: { discard: true }, audio: { codec: 'pcm-s16' } },
        };
      }
      const [format, extension] = audioContainer(mb, await track.getCodec());
      return { format, extension, options: { video: { discard: true }, audio: { forceTranscode: false } } };
    },
    onProgress,
  );
}

export async function silentVideo(file: Blob, onProgress: (value: number) => void): Promise<Job> {
  const avi = await loadAvi();
  if (await avi.isAvi(file))
    return settled(avi.silentAvi(file, onProgress).then((blob) => ({ blob, extension: 'avi' })));
  return run(
    file,
    async (mb, input) => {
      const same = sameContainer(mb, await input.getFormat());
      if (!same) throw new UnsupportedMedia('container');
      return { format: same[0], extension: same[1], options: { audio: { discard: true } } };
    },
    onProgress,
  );
}

/** Peak levels (0–1) at `bins` evenly spaced points, or null when the audio can't be decoded here. */
export async function waveform(file: Blob, duration: number, bins = 96): Promise<number[] | null> {
  // An AVI would have to be read end to end first; the waveform is skipped there.
  if (await (await loadAvi()).isAvi(file)) return null;
  const mb = await loadMediabunny();
  const input = await openInput(file);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode()) || !(duration > 0)) return null;
    const sink = new mb.AudioSampleSink(track);
    const times = Array.from({ length: bins }, (_, i) => ((i + 0.5) / bins) * duration);
    const peaks: number[] = [];
    for await (const sample of sink.samplesAtTimestamps(times)) {
      if (!sample) {
        peaks.push(0);
        continue;
      }
      const data = new Float32Array(sample.allocationSize({ planeIndex: 0, format: 'f32-planar' }) / 4);
      sample.copyTo(data, { planeIndex: 0, format: 'f32-planar' });
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value));
      peaks.push(peak);
      sample.close();
    }
    const top = Math.max(...peaks, 0.001);
    return peaks.map((peak) => peak / top);
  } catch {
    return null;
  } finally {
    input.dispose();
  }
}
