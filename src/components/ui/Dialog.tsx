import { useEffect, useId, useRef, type ReactNode } from 'react';

import { Button } from './Button';

type DialogProps = { open: boolean; title: string; onClose: () => void; children: ReactNode };

export function Dialog({ open, title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-edge bg-raised text-ink backdrop:bg-ebony/70"
    >
      {open && (
        <div className="grid gap-5 p-5">
          <div className="flex items-center justify-between gap-4">
            <h2 id={titleId} className="text-lg">
              {title}
            </h2>
            <Button variant="ghost" className="-mr-3" onClick={onClose}>
              Fechar
            </Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
