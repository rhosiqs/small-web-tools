import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { storedKeys } from '@/lib/storage';
import { clearAllStored } from '@/lib/useStored';

/**
 * Header button that removes everything this site saved in the browser. It cannot be undone and takes
 * favourites and last inputs with it, so one press only opens the question. The button and the panel
 * are siblings: the panel hangs from the header row, which keeps it inside a phone screen.
 */
export function ClearData({ className }: { className: string }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const textId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={t('header.clearData')}
        title={t('header.clearData')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (open) setOpen(false);
          else if (storedKeys().length === 0) toast(t('blocked.nothingSaved'));
          else setOpen(true);
        }}
      >
        <Icon name="trash" size={18} />
      </button>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={t('header.clearData')}
          aria-describedby={textId}
          className="absolute top-[calc(100%+6px)] right-4 z-40 w-[min(320px,calc(100vw-32px))] rounded-[14px] border border-bd bg-sf p-4 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35)] sm:right-8"
        >
          <p id={textId} className="m-0 text-[14.5px] leading-relaxed">
            {t('header.clearAsk')}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            {/* The safe choice takes the focus, so a second stray Enter does not clear anything. */}
            <Button size="sm" autoFocus onClick={close}>
              {t('actions.cancel')}
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                clearAllStored();
                close();
                toast(t('header.cleared'));
              }}
            >
              {t('actions.clear')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
