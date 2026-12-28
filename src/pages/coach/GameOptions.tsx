import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { t, useLang } from '@/i18n';

import { StrengthControl } from './StrengthControl';

type GameOptionsProps = {
  open: boolean;
  onClose: () => void;
  strength: number;
  onStrength: (value: string) => void;
  showBar: boolean;
  onShowBar: (show: boolean) => void;
  onRestart: () => void;
  onLeave: () => void;
  /** Ausente quando a partida já acabou. */
  onResign: (() => void) | undefined;
};

/** O que se mexe de vez em quando durante a partida. */
export function GameOptions({
  open,
  onClose,
  strength,
  onStrength,
  showBar,
  onShowBar,
  onRestart,
  onLeave,
  onResign,
}: GameOptionsProps) {
  useLang();
  return (
    <Dialog open={open} title={t('Opções da partida', 'Game options')} onClose={onClose}>
      <StrengthControl value={strength} onChange={onStrength} />
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={showBar}
          onChange={(event) => onShowBar(event.target.checked)}
          className="size-5 accent-ink"
        />
        {t('Mostrar a barra de quem está melhor', 'Show the bar of who’s ahead')}
      </label>
      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        <Button onClick={onRestart}>{t('Recomeçar', 'Restart')}</Button>
        <Button onClick={onLeave}>{t('Montar outra partida', 'Set up another game')}</Button>
        {onResign && (
          <Button variant="ghost" onClick={onResign}>
            {t('Desistir', 'Resign')}
          </Button>
        )}
      </div>
    </Dialog>
  );
}
