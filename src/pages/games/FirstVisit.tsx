import { Board } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { EvalBar } from '@/components/EvalBar';
import { moveLabel } from '@/components/notation';
import { both, t, useLang } from '@/i18n';

import { PastePgn } from './PastePgn';
import { UserForm } from './UserForm';

// 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6??, o erro que todo iniciante já cometeu ou puniu.
const SAMPLE = {
  color: 'b' as const,
  san: 'Nf6',
  fenBefore: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
  fenAfter: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
};

/** Tabuleiro à esquerda e planilha à direita, como na Análise: a tela explica mostrando. */
export function FirstVisit() {
  useLang();
  return (
    <div className="grid gap-5 lg:grid-cols-[min(52vw,100dvh-9rem)_minmax(0,1fr)]">
      <div className="[--board-room:9rem] max-lg:order-last">
        <div className="board-stage">
          <EvalBar score={{ type: 'mate', moves: 1, winner: 'w' }} />
          <Board
            fen={SAMPLE.fenAfter}
            lastMove={{ from: 'g8', to: 'f6' }}
            quality="blunder"
            arrows={[{ from: 'h5', to: 'f7' }]}
          />
        </div>
      </div>
      <div className="sheet grid content-between lg:mb-5">
        <div className="grid gap-5 p-4 sm:p-8">
          <div className="grid gap-3">
            <h1 className="text-2xl">
              {t('Veja onde a partida virou', 'See where the game turned')}
            </h1>
            <p className="max-w-[34rem]">
              {t(
                'O blunder analisa suas partidas do chess.com lance por lance: mostra o que foi erro, o que dava para jogar e quem estava melhor.',
                'Blunder goes through your chess.com games move by move: what went wrong, what you could have played and who was better.',
              )}
            </p>
          </div>
          <UserForm username={null} />
          <div className="flex flex-wrap items-center text-muted">
            <span>{t('Jogou em outro lugar?', 'Played somewhere else?')}</span>
            <PastePgn />
          </div>
        </div>
        <div className="border-t border-line p-4 sm:px-8 sm:py-6">
          <CoachMessage
            title={moveLabel(SAMPLE)}
            quality="blunder"
            comment={both(
              'Ataca a dama, mas esquece o peão de f7: Qxf7 é mate.',
              'Attacks the queen but forgets the f7 pawn: Qxf7 is mate.',
            )}
          />
        </div>
      </div>
    </div>
  );
}
