import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';

interface ToastItem {
  id: number;
  message: string;
  onUndo?: () => void;
}

type Show = (message: string, onUndo?: () => void) => void;

const ToastContext = createContext<Show>(() => {});

/** Toasts are only for things that happen off-screen (downloads, saves) and for why a button is blocked. */
export function useToast(): Show {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const show = useCallback<Show>((message, onUndo) => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { id, message, onUndo }]);
  }, []);
  const dismiss = useCallback((id: number) => setItems((list) => list.filter((item) => item.id !== id)), []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
      >
        {items.map((item) => (
          <ToastView key={item.id} item={item} onDone={() => dismiss(item.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ item, onDone }: { item: ToastItem; onDone: () => void }) {
  const { t } = useTranslation();
  useEffect(() => {
    const timer = window.setTimeout(onDone, item.onUndo ? 6000 : 3500);
    return () => window.clearTimeout(timer);
  }, [item.onUndo, onDone]);
  return (
    <div
      role="status"
      className="pointer-events-auto flex max-w-full items-center gap-3 rounded-[12px] bg-pr px-4 py-3 text-[15px] text-prf shadow-[0_8px_24px_rgb(0_0_0/0.25)]"
    >
      <Icon name="check" size={17} />
      <span className="min-w-0 truncate">{item.message}</span>
      {item.onUndo && (
        <button
          type="button"
          className="ml-2 cursor-pointer font-semibold underline underline-offset-2"
          onClick={() => {
            item.onUndo?.();
            onDone();
          }}
        >
          {t('actions.undo')}
        </button>
      )}
    </div>
  );
}
