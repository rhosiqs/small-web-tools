import { type DragEvent, type ReactNode, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { Icon } from './Icon';

interface DropZoneProps {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** One line naming the accepted types, e.g. "JPG, PNG, HEIC, WebP". */
  types: ReactNode;
  compact?: boolean;
  /** Compact, shaped as one cell of a file grid (the last cell after the file cards). */
  tile?: boolean;
  /** Compact bar only: replaces the generic "Drop more, or" line. */
  line?: ReactNode;
  /** Compact bar only: replaces the generic "Choose files" button label. */
  pickLabel?: ReactNode;
  className?: string;
  children?: ReactNode;
}

function countItems(event: DragEvent): number {
  return event.dataTransfer?.items?.length ?? 0;
}

/** Large drop zone while empty; a one-line drop bar once there is a file. */
export function DropZone({
  onFiles,
  accept,
  multiple = true,
  types,
  compact = false,
  tile = false,
  line,
  pickLabel,
  className,
  children,
}: DropZoneProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [dragCount, setDragCount] = useState(0);
  const depth = useRef(0);

  const pick = () => input.current?.click();
  const take = (list: FileList | null) => {
    const files = list ? Array.from(list) : [];
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };

  const handlers = {
    onDragEnter: (event: DragEvent) => {
      event.preventDefault();
      depth.current += 1;
      setDragCount(Math.max(1, countItems(event)));
    },
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setDragCount(0);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      depth.current = 0;
      setDragCount(0);
      take(event.dataTransfer?.files ?? null);
    },
  };

  const hidden = (
    <input
      ref={input}
      type="file"
      accept={accept}
      multiple={multiple}
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => {
        take(event.target.files);
        event.target.value = '';
      }}
    />
  );

  if (dragCount > 0) {
    return (
      <div
        {...handlers}
        className={cn(
          'flex items-center justify-center rounded-[14px] border border-dashed border-ac bg-acs px-4 font-semibold text-ac',
          tile ? 'h-full min-h-[76px]' : compact ? 'h-14' : 'min-h-44',
          className,
        )}
      >
        {t('states.release', { count: multiple ? dragCount : 1 })}
        {hidden}
      </div>
    );
  }

  if (tile) {
    return (
      <div {...handlers} className={cn('h-full', className)}>
        <button
          type="button"
          onClick={pick}
          className="flex h-full min-h-[76px] w-full cursor-pointer items-center gap-3 rounded-[14px] border border-dashed border-bd2 bg-sf px-3 py-2 text-left hover:border-ac hover:bg-sf2"
        >
          <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-sf2 text-tx2">
            <Icon name="upload" size={20} />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-tx">
              {pickLabel ?? (multiple ? t('actions.choose') : t('actions.chooseFile'))}
            </span>
            <span className="block truncate text-[12.5px] text-mu">{line ?? t('states.dropMore')}</span>
          </span>
        </button>
        {hidden}
      </div>
    );
  }

  if (compact) {
    return (
      <div
        {...handlers}
        className={cn(
          'flex min-h-14 items-center gap-3 rounded-[14px] border border-dashed border-bd2 bg-sf px-4 py-2 text-[14px] text-tx2',
          className,
        )}
      >
        <Icon name="upload" size={18} className="text-mu" />
        <span className="min-w-0 flex-1 truncate">{line ?? t('states.dropMore')}</span>
        {children}
        <Button size="sm" onClick={pick}>
          {pickLabel ?? (multiple ? t('actions.choose') : t('actions.chooseFile'))}
        </Button>
        {hidden}
      </div>
    );
  }

  return (
    <div
      {...handlers}
      className={cn(
        'flex min-h-44 flex-col items-center justify-center gap-2 rounded-[14px] border border-dashed border-bd2 bg-sf px-6 py-8 text-center',
        className,
      )}
    >
      <Icon name="upload" size={24} className="text-tx2" />
      <p className="m-0 text-[15px] text-tx">
        <Trans
          i18nKey={multiple ? 'states.dropFilesLine' : 'states.dropFileLine'}
          components={{
            b: <b className="font-semibold" />,
            pick: (
              <button
                type="button"
                onClick={pick}
                className="cursor-pointer font-medium text-ac underline underline-offset-2"
              />
            ),
          }}
        />
      </p>
      <p className="m-0 text-[13px] text-mu">
        {types} · {t('states.staysHere')}
      </p>
      {children}
      {hidden}
    </div>
  );
}
