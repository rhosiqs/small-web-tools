import { type CSSProperties, useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { widthInEms } from './entries';

/**
 * The large popup that announces what the wheel picked. Mount it to open it. Every way out (button,
 * Esc, backdrop) goes through the dialog's own close event, so `onClose` runs exactly once.
 */
export function WinnerDialog({
  name,
  strip,
  onRemove,
  onClose,
}: {
  name: string;
  /** Colours of the slice that was picked. */
  strip: CSSProperties;
  /** Left out when the entry has already been taken off the list. */
  onRemove?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('random');
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const nameId = useId();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    closeButton.current?.focus();
  }, []);

  const close = () => dialog.current?.close();

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click only; Esc closes the dialog natively
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) close();
      }}
      aria-labelledby={titleId}
      aria-describedby={nameId}
      className="m-auto w-[min(720px,calc(100vw-32px))] animate-[pop_220ms_ease-out] overflow-hidden rounded-[20px] border border-bd bg-sf p-0 text-tx shadow-[0_24px_64px_rgb(0_0_0/0.3)] backdrop:bg-black/50"
    >
      {/* The buttons stick to the bottom of the scroll area, so a very long entry never hides them. */}
      <div className="max-h-[calc(100dvh-48px)] overflow-y-auto">
        <h2 id={titleId} className="m-0 px-6 py-3.5 text-center text-[18px] font-bold" style={strip}>
          {t('picked')}
        </h2>
        <div className="@container px-6 py-10 sm:py-14">
          <p
            id={nameId}
            className="m-0 text-center font-head leading-tight font-extrabold text-balance [overflow-wrap:anywhere]"
            // As large as fits on one line; long entries stop shrinking at 30px and wrap instead.
            style={{ fontSize: `clamp(30px, ${(92 / widthInEms(name)).toFixed(2)}cqi, 144px)` }}
          >
            {name}
          </p>
        </div>
        <div className="sticky bottom-0 flex flex-wrap justify-center gap-2.5 border-t border-bd bg-sf px-6 py-4">
          {onRemove && (
            <Button
              size="lg"
              onClick={() => {
                onRemove();
                close();
              }}
            >
              {t('removeEntry')}
            </Button>
          )}
          <Button ref={closeButton} variant="accent" size="lg" className="min-w-32" onClick={close}>
            {t('close')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
