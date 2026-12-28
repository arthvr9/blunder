import { useEffect } from 'react';

import { t, useLang } from '@/i18n';

import { Button } from './ui/Button';

type MoveNavigatorProps = {
  ply: number;
  total: number;
  onChange: (ply: number) => void;
  /** Lances com erro, em ordem. Sem isto, os botões de erro não aparecem. */
  errors?: number[];
};

const ICONS = {
  start: 'M5 5v14M19 5l-10 7 10 7z',
  back: 'M16 5 6 12l10 7z',
  forward: 'M8 5l10 7-10 7z',
  end: 'M19 5v14M5 5l10 7-10 7z',
  previousError: 'M14 5l-7 7 7 7',
};

/** Botões + teclas ← → Home End e Shift+setas. Monte só um por tela: as teclas valem para a página. */
export function MoveNavigator({ ply, total, onChange, errors = [] }: MoveNavigatorProps) {
  useLang();
  const previousError = errors.findLast((error) => error < ply);
  const nextError = errors.find((error) => error > ply);
  const go = (next: number | undefined) => {
    if (next !== undefined && next !== ply && next >= 0 && next <= total) onChange(next);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest('input:not([type=range]), textarea, select, dialog, [contenteditable]')
      ) {
        return;
      }
      const keys: Record<string, number | undefined> = event.shiftKey
        ? { ArrowLeft: previousError, ArrowRight: nextError }
        : { Home: 0, ArrowLeft: ply - 1, ArrowRight: ply + 1, End: total };
      if (!(event.key in keys)) return;
      event.preventDefault();
      go(keys[event.key]);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const step = (icon: keyof typeof ICONS, label: string, target: number, className: string) => {
    const off = target === ply || target < 0 || target > total;
    return (
      <button
        type="button"
        aria-label={label}
        title={label}
        // aria-disabled mantém o foco no botão ao chegar no fim.
        aria-disabled={off}
        onClick={() => go(target)}
        className={`grid h-11 place-items-center transition-transform duration-100 active:translate-y-px aria-disabled:cursor-default aria-disabled:opacity-40 ${className}`}
      >
        <Icon path={ICONS[icon]} />
      </button>
    );
  };
  const key = 'min-w-14 flex-1 bg-raised hover:bg-line';
  const edge = 'w-9 rounded-md text-muted hover:text-ink max-sm:hidden';

  return (
    <div
      role="group"
      aria-label={t('Navegar pelos lances', 'Step through the moves')}
      className="flex gap-1.5 sm:grid sm:content-center"
    >
      <div className="flex flex-1 gap-0.5">
        {step('start', t('Início da partida', 'Start of the game'), 0, edge)}
        {step('back', t('Lance anterior', 'Previous move'), ply - 1, `${key} rounded-l-md`)}
        {step('forward', t('Próximo lance', 'Next move'), ply + 1, `${key} rounded-r-md`)}
        {step('end', t('Fim da partida', 'End of the game'), total, edge)}
      </div>
      {errors.length > 0 && (
        <div className="flex gap-0.5">
          <Button
            variant="ghost"
            className="w-9 px-0!"
            aria-label={t('Erro anterior', 'Previous mistake')}
            title={t('Erro anterior (Shift + ←)', 'Previous mistake (Shift + ←)')}
            disabled={previousError === undefined}
            onClick={() => go(previousError)}
          >
            <Icon path={ICONS.previousError} outline />
          </Button>
          <Button
            variant="primary"
            className="flex-1 px-4! whitespace-nowrap"
            title="Shift + →"
            disabled={nextError === undefined}
            onClick={() => go(nextError)}
          >
            {t('Próximo erro', 'Next mistake')}
          </Button>
        </div>
      )}
    </div>
  );
}

function Icon({ path, outline = false }: { path: string; outline?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className={`size-5 stroke-current [stroke-linejoin:round] ${outline ? 'fill-none stroke-3' : 'fill-current stroke-2'}`}
    >
      <path d={path} />
    </svg>
  );
}
