import { useEffect } from 'react';

import { Button } from './ui/Button';

type MoveNavigatorProps = {
  ply: number;
  total: number;
  onChange: (ply: number) => void;
};

const STEPS = [
  { key: 'Home', label: 'Início da partida', path: 'M6 5v14M18 5l-9 7 9 7z', target: () => 0 },
  {
    key: 'ArrowLeft',
    label: 'Lance anterior',
    path: 'M16 5l-9 7 9 7z',
    target: (ply: number) => ply - 1,
  },
  {
    key: 'ArrowRight',
    label: 'Próximo lance',
    path: 'M8 5l9 7-9 7z',
    target: (ply: number) => ply + 1,
  },
  {
    key: 'End',
    label: 'Fim da partida',
    path: 'M18 5v14M6 5l9 7-9 7z',
    target: (_: number, total: number) => total,
  },
];

/** Botões + teclas ← → Home End. Monte só um por tela: as teclas valem para a página toda. */
export function MoveNavigator({ ply, total, onChange }: MoveNavigatorProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, select, dialog, [contenteditable]')
      ) {
        return;
      }
      const step = STEPS.find(({ key }) => key === event.key);
      if (!step) return;
      event.preventDefault();
      const next = step.target(ply, total);
      if (next !== ply && next >= 0 && next <= total) onChange(next);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ply, total, onChange]);

  return (
    <div role="group" aria-label="Navegar pelos lances" className="grid grid-cols-4 gap-1">
      {STEPS.map(({ key, label, path, target }) => {
        const next = target(ply, total);
        return (
          <Button
            key={key}
            aria-label={label}
            title={label}
            // aria-disabled mantém o foco no botão ao chegar no fim.
            aria-disabled={next === ply || next < 0 || next > total}
            onClick={() => next !== ply && next >= 0 && next <= total && onChange(next)}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-45"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="size-5 fill-current stroke-current stroke-2 [stroke-linejoin:round]"
            >
              <path d={path} />
            </svg>
          </Button>
        );
      })}
    </div>
  );
}
