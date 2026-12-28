import { useQueryClient } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AccuracySummary } from '@/components/AccuracySummary';
import { AdvantageChart } from '@/components/AdvantageChart';
import { AlternativesList } from '@/components/AlternativesList';
import { Board } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { EvalBar } from '@/components/EvalBar';
import { MoveList } from '@/components/MoveList';
import { MoveNavigator } from '@/components/MoveNavigator';
import { figurine, moveLabel } from '@/components/notation';
import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Progress } from '@/components/ui/Progress';
import { Select } from '@/components/ui/Select';
import { saveSettings } from '@/data';
import type { Alternative, Color, Game, GameReview, MoveReview, Settings } from '@/types';

import { analyzeNow, cancelAnalysis, useAnalysisQueue } from './queue';
import { sideOf } from './side';

type PlayedMove = Pick<MoveReview, 'color' | 'san' | 'uci' | 'fenBefore' | 'fenAfter'>;

const DEPTHS = [
  { value: '12', label: 'Rápida' },
  { value: '14', label: 'Normal' },
  { value: '18', label: 'Profunda (demora mais)' },
];
const DATE = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' });

const squares = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });

/** Lances direto do PGN, para navegar antes de a análise existir. */
function playedMoves(pgn: string): PlayedMove[] {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return []; // a análise falha com a mesma causa e mostra a mensagem
  }
  return chess.history({ verbose: true }).map((move) => ({
    color: move.color,
    san: move.san,
    uci: move.lan,
    fenBefore: move.before,
    fenAfter: move.after,
  }));
}

/** Monte com key={game.id}: o estado pertence a uma partida só. */
export function ReviewScreen({
  game,
  review,
  settings,
}: {
  game: Game;
  review: GameReview | null;
  settings: Settings;
}) {
  const client = useQueryClient();
  const queue = useAnalysisQueue();
  const [params, setParams] = useSearchParams();
  const [flipped, setFlipped] = useState(false);
  const [preview, setPreview] = useState<Alternative | null>(null);
  const [pinned, setPinned] = useState<Alternative | null>(null);

  // Antes da pintura, para não piscar "análise cancelada". Repetir a chamada não tem efeito.
  useLayoutEffect(() => {
    if (!review) analyzeNow(game, settings.depth);
    // Só ao abrir a tela: cancelar não pode recomeçar sozinho.
  }, []);

  const played = useMemo(() => playedMoves(game.pgn), [game.pgn]);
  const moves = review?.moves ?? played;
  const ply = Math.min(moves.length, Math.max(0, Math.trunc(Number(params.get('lance'))) || 0));
  const move = moves[ply - 1];
  const reviewed = review?.moves[ply - 1];
  const alternative = preview ?? pinned;
  const fen =
    alternative && move
      ? move.fenBefore
      : (move?.fenAfter ?? moves[0]?.fenBefore ?? new Chess().fen());
  const over = useMemo(() => new Chess(fen).isGameOver(), [fen]);

  const userSide = sideOf(game, settings.username);
  const side = userSide ?? 'w';
  const orientation = flipped ? (side === 'w' ? 'b' : 'w') : side;
  const errors = (review?.moves ?? []).filter(
    ({ color, quality }) =>
      (quality === 'mistake' || quality === 'blunder') && (!userSide || color === userSide),
  );
  const previousError = errors.findLast((error) => error.ply < ply)?.ply;
  const nextError = errors.find((error) => error.ply > ply)?.ply;

  const go = (next: number | undefined) => {
    if (next === undefined) return;
    setPreview(null);
    setPinned(null);
    setParams(next === 0 ? {} : { lance: String(next) }, {
      replace: true,
      preventScrollReset: true,
      flushSync: true, // teclas rápidas partem sempre do lance já na tela
    });
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;
      event.preventDefault();
      go(event.key === 'ArrowLeft' ? previousError : nextError);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const job = queue.jobs.find((queued) => queued.game.id === game.id);
  const error = queue.errors[game.id]?.message;
  const players = { w: game.white.username, b: game.black.username };

  const reanalyze = async (depth: number) => {
    analyzeNow(game, depth);
    client.setQueryData(['settings'], await saveSettings({ depth }));
  };

  const progress = job && (
    <div className="grid max-w-prose justify-items-start gap-3">
      <div className="w-full">
        <Progress
          label="Analisando as posições"
          done={job.done}
          total={job.total || moves.length + 1}
        />
      </div>
      <Button onClick={() => cancelAnalysis(game.id)}>Cancelar análise</Button>
    </div>
  );
  const failure = error && (
    <Notice
      kind="error"
      title="A análise não terminou"
      action={<Button onClick={() => analyzeNow(game, settings.depth)}>Tentar de novo</Button>}
    >
      {error}
    </Notice>
  );

  const turn = fen.split(' ')[1] === 'w' ? 'brancas' : 'pretas';
  const caption =
    alternative && move
      ? `Antes de ${moveLabel(move)}, vez das ${turn}. A seta mostra ${figurine(alternative.san)}.`
      : move && ply === moves.length
        ? `Fim da partida${game.termination ? `: ${game.termination}` : ''}`
        : `Vez das ${turn}`;

  return (
    <div className="grid gap-x-8 gap-y-10">
      <title>{`${players.w} × ${players.b} | Blunder`}</title>
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-y-4">
        <header className="flex flex-wrap items-baseline gap-x-4 lg:col-span-2">
          <h1 className="text-lg break-words">
            {players.w} × {players.b}
          </h1>
          <p className="text-muted">
            {[
              game.result === '*' ? null : game.result.replace('-', '–').replaceAll('1/2', '½'),
              game.termination,
              game.opening,
              DATE.format(game.endTime),
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        </header>

        <div className="grid min-w-0 content-start gap-3 self-start lg:sticky lg:top-6 [--board-room:19rem] lg:w-[min(48vw,100dvh-13rem)] lg:[--board-room:16.25rem]">
          <div className="board-stage">
            <EvalBar
              score={
                (alternative ? reviewed?.scoreBefore : reviewed?.scoreAfter) ??
                review?.initialScore ??
                null
              }
              orientation={orientation}
            />
            <Board
              fen={fen}
              orientation={orientation}
              lastMove={alternative || !move ? null : squares(move.uci)}
              quality={alternative ? null : reviewed?.quality}
              arrows={alternative ? [squares(alternative.uci)] : []}
              silent={alternative !== null}
            />
          </div>
          <p className="min-h-6">{caption}</p>
          <MoveNavigator ply={ply} total={moves.length} onChange={go} />
          <div className="grid grid-cols-3 gap-1">
            <Button
              className="px-2!"
              title="Shift + seta para a esquerda"
              disabled={previousError === undefined}
              onClick={() => go(previousError)}
            >
              Erro anterior
            </Button>
            <Button
              className="px-2!"
              title="Shift + seta para a direita"
              disabled={nextError === undefined}
              onClick={() => go(nextError)}
            >
              Próximo erro
            </Button>
            <Button className="px-2!" onClick={() => setFlipped(!flipped)}>
              <span>
                Virar<span className="max-sm:sr-only"> tabuleiro</span>
              </span>
            </Button>
          </div>
        </div>

        {review ? (
          <div className="grid min-w-0 content-start gap-x-8 gap-y-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(14rem,1fr)]">
            <div className="max-lg:order-1 xl:col-span-2">
              <AdvantageChart review={review} currentPly={ply} onSelectPly={go} />
            </div>
            <div className="grid content-start gap-6">
              <CoachMessage
                title={reviewed ? moveLabel(reviewed) : 'Resumo da partida'}
                quality={reviewed?.quality}
                comment={reviewed?.comment ?? review.summary}
                score={reviewed?.scoreAfter}
                tip={reviewed?.tip}
                actions={
                  ply === 0 &&
                  nextError !== undefined && (
                    <Button variant="primary" onClick={() => go(nextError)}>
                      Ver {userSide ? 'meu' : 'o'} primeiro erro
                    </Button>
                  )
                }
              />
              {reviewed && (
                <section className="grid gap-1">
                  <h2 className="text-lg">
                    {reviewed.quality === 'best' || reviewed.quality === 'good'
                      ? 'Melhores lances nesta posição'
                      : 'O que jogar no lugar'}
                  </h2>
                  <AlternativesList
                    alternatives={reviewed.alternatives}
                    selectedUci={pinned?.uci}
                    onPreview={setPreview}
                    onSelect={setPinned}
                  />
                </section>
              )}
              {!over && (
                <Link
                  to={`/coach?fen=${encodeURIComponent(fen)}&cor=${side}`}
                  className={`${buttonClass()} justify-self-start`}
                >
                  Continuar daqui contra o coach
                </Link>
              )}
            </div>
            <section aria-label="Lances" className="h-96 max-lg:order-2">
              <MoveList
                moves={review.moves}
                turningPoints={review.turningPoints}
                currentPly={ply}
                onSelectPly={go}
              />
            </section>
          </div>
        ) : (
          <div className="grid content-start gap-4">
            {progress && (
              <>
                <h2 className="text-xl">Analisando a partida</h2>
                <p className="max-w-prose text-muted">
                  O computador está avaliando cada posição. Enquanto isso, já dá para rever os
                  lances no tabuleiro ou ir para outra tela: a análise continua.
                </p>
                {progress}
              </>
            )}
            {!job &&
              (failure ?? (
                <Notice
                  kind="empty"
                  title="Análise cancelada"
                  action={
                    <Button variant="primary" onClick={() => analyzeNow(game, settings.depth)}>
                      Analisar esta partida
                    </Button>
                  }
                >
                  Você ainda pode rever os lances no tabuleiro.
                </Notice>
              ))}
          </div>
        )}
      </div>

      {review && (
        <div className="grid items-start gap-8 border-t border-line pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <section className="grid gap-3">
            {/* Na posição inicial o resumo já está ao lado do tabuleiro. */}
            {ply > 0 && (
              <>
                <h2 className="text-xl">Resumo da partida</h2>
                <p className="mb-3 max-w-prose">{figurine(review.summary)}</p>
              </>
            )}
            <h2 className="text-xl">
              {userSide ? 'Para você melhorar' : 'Para as brancas melhorarem'}
            </h2>
            <Tips tips={review.tips[side]} />
            <details>
              <summary className="w-fit py-1 underline underline-offset-4 hover:text-ink">
                Dicas para {userSide ? players[otherSide(side)] : 'as pretas'}
              </summary>
              <div className="mt-2">
                <Tips tips={review.tips[otherSide(side)]} />
              </div>
            </details>
          </section>
          <div className="grid gap-6">
            <AccuracySummary
              players={players}
              accuracy={review.accuracy}
              counts={review.counts}
            />
            {!job && failure}
            {progress || <Reanalyze depth={settings.depth} onStart={reanalyze} />}
          </div>
        </div>
      )}
    </div>
  );
}

const otherSide = (side: Color): Color => (side === 'w' ? 'b' : 'w');

function Tips({ tips }: { tips: string[] }) {
  return (
    <ul className="grid max-w-prose list-disc gap-2 pl-5">
      {tips.map((tip) => (
        <li key={tip}>{figurine(tip)}</li>
      ))}
    </ul>
  );
}

function Reanalyze({ depth, onStart }: { depth: number; onStart: (depth: number) => void }) {
  const [value, setValue] = useState(String(depth));
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Select
        label="Profundidade da análise"
        options={DEPTHS}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="min-w-48 flex-1"
      />
      <Button onClick={() => onStart(Number(value))}>Analisar de novo</Button>
    </div>
  );
}
