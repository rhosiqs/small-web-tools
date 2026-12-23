/** The playhead shared by the picture, the transport buttons and the timeline. */
import { stepFrames } from './timecode';

/** Arrow keys and step buttons move this far when the file has no frames. */
export const AUDIO_STEP = 0.1;

export class Player {
  /** Playhead position in seconds. While dragging it leads; the picture follows as fast as it can seek. */
  time = 0;
  playing = false;
  muted = false;
  /** False once the browser has said it can't play this file. */
  playable: boolean;
  private media: HTMLMediaElement | null = null;
  private listeners = new Set<() => void>();
  private frame = 0;
  private late = false;

  constructor(
    readonly duration: number,
    readonly fps: number | null,
    playable: boolean,
  ) {
    this.playable = playable;
  }

  /** Called on every change, up to once per screen refresh while playing. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit() {
    for (const listener of this.listeners) listener();
  }

  /** Ref callback for the <video> or <audio> element. */
  attach = (media: HTMLMediaElement | null) => {
    if (!media) return;
    this.media = media;
    media.muted = this.muted;
    const events: Record<string, () => void> = {
      loadedmetadata: () => this.time > 0 && this.apply(),
      seeked: () => {
        if (!this.late) return;
        this.late = false;
        this.apply();
      },
      play: () => this.setPlaying(true),
      pause: () => this.setPlaying(false),
      ended: () => this.setPlaying(false),
      // Full screen shows the browser's own controls, which seek and mute too.
      timeupdate: () => this.follow(),
      volumechange: () => {
        this.muted = media.muted;
        this.emit();
      },
      error: () => {
        this.playable = false;
        this.setPlaying(false);
      },
    };
    for (const [name, listener] of Object.entries(events)) media.addEventListener(name, listener);
    return () => {
      for (const [name, listener] of Object.entries(events)) media.removeEventListener(name, listener);
      media.pause();
      cancelAnimationFrame(this.frame);
      this.media = null;
      this.playing = false;
    };
  };

  private setPlaying(playing: boolean) {
    this.playing = playing;
    cancelAnimationFrame(this.frame);
    if (playing) this.tick();
    else this.emit();
  }

  private tick = () => {
    this.follow();
    this.frame = requestAnimationFrame(this.tick);
  };

  /** Takes the time from the media, unless a seek is still on its way there. */
  private follow() {
    const { media } = this;
    if (!media || media.seeking || this.late || media.readyState < 1) return;
    if (!this.playing && Math.abs(media.currentTime - this.time) < 0.002) return;
    this.time = Math.min(this.duration, media.currentTime);
    this.emit();
  }

  /** One seek at a time: starting a new one before the last frame is drawn would show no frames at all. */
  private apply() {
    const { media } = this;
    if (!media || media.readyState < 1) return;
    if (media.seeking) this.late = true;
    else media.currentTime = this.time;
  }

  seek(seconds: number) {
    this.time = Math.min(this.duration, Math.max(0, seconds));
    this.apply();
    this.emit();
  }

  /** Moves by whole frames, or by tenths of a second in a file without frames. */
  step(count: number) {
    this.pause();
    this.seek(this.fps ? stepFrames(this.time, count, this.fps) : this.time + count * AUDIO_STEP);
  }

  play() {
    const { media } = this;
    if (!media || !this.playable) return;
    if (this.time >= this.duration - 0.05) this.seek(0);
    void media.play().catch(() => undefined);
  }

  pause() {
    this.media?.pause();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  toggleMuted() {
    this.muted = !this.muted;
    if (this.media) this.media.muted = this.muted;
    this.emit();
  }
}
