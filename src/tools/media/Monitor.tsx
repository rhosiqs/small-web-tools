import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import type { Player } from './player';

interface MonitorProps {
  player: Player;
  file: File;
  url: string;
}

/** The picture at the playhead. */
export function Monitor({ player, file, url }: MonitorProps) {
  const { t } = useTranslation('media');
  const video = useRef<HTMLVideoElement | null>(null);
  const playable = useSyncExternalStore(player.subscribe, () => player.playable);
  const [picture, setPicture] = useState(true);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === video.current && Boolean(video.current));
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  // Kept the same between renders: a new ref callback would detach the player, which stops playback.
  const attach = useCallback(
    (element: HTMLVideoElement | null) => {
      video.current = element;
      return player.attach(element);
    },
    [player],
  );
  const shown = playable && picture;
  return (
    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#1A1916]">
      {/* biome-ignore lint/a11y/useMediaCaption: a preview of the person's own file; no captions exist */}
      <video
        ref={attach}
        // Without a time, iPhones show no picture until the video plays.
        src={`${url}#t=0.001`}
        preload="auto"
        controls={full}
        playsInline
        onLoadedMetadata={(event) => setPicture(event.currentTarget.videoWidth > 0)}
        className="size-full object-contain"
        hidden={!shown}
      />
      {shown ? (
        <IconButton
          icon="expand"
          size="sm"
          label={t('fullScreen')}
          onClick={() => {
            const element = video.current as
              | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
              | null;
            // iPhones only offer full screen through the older call.
            if (element?.requestFullscreen) void element.requestFullscreen().catch(() => undefined);
            else element?.webkitEnterFullscreen?.();
          }}
          className="absolute right-2 bottom-2 border-transparent bg-black/60 text-white hover:bg-black/80"
        />
      ) : (
        <NoPicture text={t(playable ? 'noPicture' : 'cantPlay')} />
      )}
      <span className="sr-only">{file.name}</span>
    </div>
  );
}

function NoPicture({ text }: { text: string }) {
  return (
    <p className="m-0 flex flex-col items-center gap-2 px-4 text-center text-[13px] text-white/75">
      <Icon name="video" size={26} />
      {text}
    </p>
  );
}

/** Browsers can't play AVI. Motion JPEG frames are pictures, so those still follow the playhead. */
export function AviMonitor({ player, file }: Omit<MonitorProps, 'url'>) {
  const { t } = useTranslation('media');
  const image = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<'reading' | 'picture' | 'none'>('reading');
  useEffect(() => {
    let live = true;
    let frames: Blob[] | null = null;
    let shown: Blob | null = null;
    let url = '';
    const show = (frame: Blob | undefined) => {
      if (!live || !frame || frame === shown || !image.current) return;
      shown = frame;
      const old = url;
      url = URL.createObjectURL(frame);
      image.current.src = url;
      URL.revokeObjectURL(old);
      setState('picture');
    };
    const follow = () => {
      if (!frames) return;
      show(frames[Math.min(frames.length - 1, Math.floor((player.time / player.duration) * frames.length))]);
    };
    void import('./avi')
      .then(({ aviFrames }) => aviFrames(file, show))
      .then((all) => {
        if (!live) return;
        frames = all;
        if (all?.length) follow();
        else setState('none');
      })
      .catch(() => live && setState('none'));
    const stop = player.subscribe(follow);
    return () => {
      live = false;
      stop();
      URL.revokeObjectURL(url);
    };
  }, [player, file]);
  return (
    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#1A1916]">
      <img ref={image} alt="" hidden={state !== 'picture'} className="size-full object-contain" />
      {state === 'none' && <NoPicture text={t('noPlayback')} />}
    </div>
  );
}
