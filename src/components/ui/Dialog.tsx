import { useEffect, useId, useRef, type ReactNode } from 'react';

import { t, useLang } from '@/i18n';

import { Button } from './Button';

type DialogProps = { open: boolean; title: string; onClose: () => void; children: ReactNode };

export function Dialog({ open, title, onClose, children }: DialogProps) {
  useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return ref.current?.close();
    ref.current?.showModal();
    // O React não repassa `autofocus`, e sem ele o foco cairia em "Fechar".
    ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="sheet m-auto w-[min(32rem,calc(100vw-2rem))] open:animate-[dialog-in_160ms_var(--ease-land)] backdrop:bg-ebony/70"
    >
      {open && (
        <div className="grid gap-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <h2 id={titleId} className="text-lg">
              {title}
            </h2>
            <Button variant="ghost" className="-mr-2" onClick={onClose}>
              {t('Fechar', 'Close')}
            </Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
