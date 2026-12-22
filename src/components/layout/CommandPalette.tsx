import { useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryTile } from '@/components/ui/CategoryTile';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/cn';
import { searchTools } from '@/lib/search';

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    else if (!open && node.open) node.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click only; Esc closes the dialog natively
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
      aria-label={t('header.searchTools')}
      className="m-auto mt-[12vh] w-[min(560px,calc(100vw-32px))] overflow-hidden rounded-[16px] border border-bd bg-sf p-0 text-tx shadow-[0_24px_64px_rgb(0_0_0/0.3)] backdrop:bg-black/40"
    >
      {open && <PaletteBody onClose={onClose} />}
    </dialog>
  );
}

/** Mounted only while the palette is open, so no page carries a hidden copy of the tool list. */
function PaletteBody({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const results = useMemo(() => searchTools(query), [query]);

  const go = (index: number) => {
    const tool = results[index];
    if (!tool) return;
    onClose();
    void navigate({ to: tool.path });
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-bd px-4">
        <Icon name="search" size={20} className="text-mu" />
        <input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((index) => Math.min(results.length - 1, index + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((index) => Math.max(0, index - 1));
            } else if (event.key === 'Enter') {
              event.preventDefault();
              go(active);
            }
          }}
          placeholder={t('palette.placeholder')}
          aria-label={t('header.searchTools')}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={results[active] ? `palette-${results[active].id}` : undefined}
          className="h-14 min-w-0 flex-1 bg-transparent text-[16px] outline-none"
        />
      </div>
      <div id="palette-list" role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
        {results.map((tool, index) => (
          // biome-ignore lint/a11y/useFocusableInteractive: focus stays in the combobox input (aria-activedescendant pattern)
          // biome-ignore lint/a11y/useKeyWithClickEvents: keyboard selection is handled by the combobox input
          <div
            key={tool.id}
            id={`palette-${tool.id}`}
            role="option"
            aria-selected={index === active}
            onMouseMove={() => setActive(index)}
            onClick={() => go(index)}
            className={cn(
              'flex h-12 cursor-pointer items-center gap-3 rounded-[10px] px-2.5 text-[15px] font-medium',
              index === active && 'bg-sf2',
            )}
          >
            <CategoryTile category={tool.category} icon={tool.icon} size="sm" />
            {t(`tools.${tool.id}.name`)}
          </div>
        ))}
        {results.length === 0 && <div className="px-3 py-4 text-[14px] text-mu">{t('palette.empty')}</div>}
      </div>
      <div className="border-t border-bd px-4 py-2 text-[12.5px] text-mu">{t('palette.hint')}</div>
    </>
  );
}
