import { useQueryClient } from '@tanstack/react-query';
import { Chess } from 'chess.js';
import { useLayoutEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { AdvantageChart } from '@/components/AdvantageChart';
import { AlternativesList } from '@/components/AlternativesList';
import { AnalysisTimeline } from '@/components/AnalysisTimeline';
import { Board, type BoardMove } from '@/components/Board';
import { CoachMessage } from '@/components/CoachMessage';
import { EvalBar } from '@/components/EvalBar';
import { GameInText } from '@/components/GameInText';
import { MoveList } from '@/components/MoveList';
import { MoveNavigator } from '@/components/MoveNavigator';
import { figurine, moveLabel } from '@/components/notation';
import { PlayerBar } from '@/components/PlayerBar';
import { QualityTable } from '@/components/QualityTable';
import { ResultTable } from '@/components/ResultTable';
import { ShareMove } from '@/components/ShareMove';
import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Select } from '@/components/ui/Select';
import { saveSettings } from '@/data';
import { exportPgn } from '@/data/export';
import { getLocale, t, useLang, type Localized } from '@/i18n';
import {
  isError,
  type Alternative,
  type Color,
  type Game,
  type GameReview,
  type Settings,
} from '@/types';

import { analyzeNow, cancelAnalysis, useAnalysisQueue } from './queue';
import { sideOf } from './side';
import { playMove, toPlayed, type PlayedMove, type Variation } from './variation';
import { useLiveEval, VariationPanel } from './VariationPanel';

const squares = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4) });
const otherSide = (side: Color): Color => (side === 'w' ? 'b' : 'w');

/** Lances direto do PGN, para navegar antes de a análise existir. */
function playedMoves(pgn: string): PlayedMove[] {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return []; // a análise falha com a mesma causa e mostra a mensagem
  }
  return chess.history({ verbose: true }).map((move, index) => toPlayed(move, index + 1));
}

/** Relógio de um lado depois do lance `ply`; null quando a partida não tem relógio. */
function clockAt(game: Game, review: GameReview | null, ply: number, side: Color): number | null {
  if (!review?.moves.some(({ clockSeconds }) => clockSeconds !== null)) return null;
  const last = review.moves.slice(0, ply).findLast(({ color }) => color === side);
  if (last) return last.clockSeconds;
  const initial = game.timeControl?.match(/^\d+(?=\+|$)/)?.[0];
  return initial ? Number(initial) : null;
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
  const lang = useLang();
  const client = useQueryClient();
  const queue = useAnalysisQueue();
  const [params, setParams] = useSearchParams();
  const [flipped, setFlipped] = useState(false);
  const [preview, setPreview] = useState<Alternative | null>(null);
  const [pinned, setPinned] = useState<Alternative | null>(null);
  const [variation, setVariation] = useState<Variation | null>(null);
  // Quem viu a análise rodar vê o gráfico se desenhar; quem abre uma partida pronta, não.
  const [watched] = useState(review === null);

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
  const step = variation?.moves[variation.at - 1];
  const live = useLiveEval(step);
  // Uma alternativa da partida é vista de antes do lance jogado; a da variante, de onde se está.
  const rewound = !step && alternative !== null && move !== undefined;
  const fen =
    step?.fenAfter ??
    (rewound ? move.fenBefore : (move?.fenAfter ?? moves[0]?.fenBefore ?? new Chess().fen()));
  const shownPly = variation?.base ?? ply;
  const over = useMemo(() => new Chess(fen).isGameOver(), [fen]);

  const userSide = sideOf(game, settings.username);
  const side = userSide ?? 'w';
  const orientation = flipped ? otherSide(side) : side;
  const errors = useMemo(
    () =>
      (review?.moves ?? [])
        .filter(({ color, quality }) => isError(quality) && (!userSide || color === userSide))
        .map((error) => error.ply),
    [review, userSide],
  );

  const go = (next: number) => {
    setPreview(null);
    setPinned(null);
    setVariation(null);
    setParams(next === 0 ? {} : { lance: String(next) }, {
      replace: true,
      preventScrollReset: true,
      flushSync: true, // teclas rápidas partem sempre do lance já na tela
    });
  };

  const play = (played: BoardMove) => {
    const next = playMove(moves, { from: rewound ? ply - 1 : ply, fen, variation }, played);
    if (!next.variation) {
      go(next.ply);
      return true;
    }
    setPreview(null);
    setPinned(null);
    setVariation(next.variation);
    return true;
  };
  /** Setas e botões contam os lances da variante; antes do primeiro dela, é a partida. */
  const goInVariation = (next: number) => {
    if (!variation || next <= variation.base) {
      go(next);
      return;
    }
    setPreview(null);
    setVariation({ ...variation, at: next - variation.base });
  };

  const job = queue.jobs.find((queued) => queued.game.id === game.id);
  const error = queue.errors[game.id]?.message;
  const players = { w: game.white.username, b: game.black.username };
  const reanalyze = async (depth: number) => {
    analyzeNow(game, depth);
    client.setQueryData(['settings'], await saveSettings({ depth }));
  };

  const cancel = (
    <Button
      variant="ghost"
      className="-ml-2 justify-self-start"
      onClick={() => cancelAnalysis(game.id)}
    >
      {t('Cancelar análise', 'Cancel analysis')}
    </Button>
  );
  const failure = error && (
    <Notice
      kind="error"
      title={t('A análise parou no meio', 'The analysis stopped halfway')}
      action={
        <Button onClick={() => analyzeNow(game, settings.depth)}>
          {t('Tentar de novo', 'Try again')}
        </Button>
      }
    >
      {typeof error === 'string' ? error : t(error)}
    </Notice>
  );

  const details = useMemo(
    () =>
      [
        game.opening,
        game.termination && t(game.termination),
        new Date(game.endTime).toLocaleDateString(getLocale(), { dateStyle: 'medium' }),
      ]
        .filter(Boolean)
        .join(', '),
    [game, lang],
  );
  const toMove: Color = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const player = (color: Color) => (
    <PlayerBar
      color={color}
      name={players[color]}
      clock={clockAt(game, review, shownPly, color)}
      active={!over && (step !== undefined || ply < moves.length) && toMove === color}
    />
  );
  const tryIt = t(
    'Quer testar outro lance? Mexa as peças no tabuleiro.',
    'Want to try another move? Move the pieces on the board.',
  );
  const shownMove = step ?? (rewound ? undefined : move);
  const arrow = alternative ?? (step && live.lines[0]);
  const options = reviewed?.alternatives.filter(({ uci }) => uci !== reviewed.uci) ?? [];

  return (
    <div className="grid gap-10">
      <title>{`${players.w} × ${players.b} | Blunder`}</title>
      <h1 className="sr-only">
        {players.w} × {players.b}
      </h1>

      <div className="grid gap-3 lg:h-[calc(100dvh-4.25rem)] lg:min-h-[34rem] lg:grid-cols-[auto_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_auto] lg:gap-x-5">
        <div className="min-w-0 [--board-room:20rem] lg:w-[min(47vw,100dvh-14.25rem)] lg:[--board-room:17.125rem]">
          <div className="pl-11.5">{player(otherSide(orientation))}</div>
          <div className="board-stage">
            <EvalBar
              score={
                live.score ??
                (rewound ? reviewed?.scoreBefore : reviewed?.scoreAfter) ??
                review?.initialScore ??
                null
              }
              orientation={orientation}
            />
            <Board
              fen={fen}
              orientation={orientation}
              interactive={!over}
              onMove={play}
              lastMove={shownMove ? squares(shownMove.uci) : null}
              quality={step ? live.review?.quality : rewound ? null : reviewed?.quality}
              arrows={arrow ? [squares(arrow.uci)] : []}
              silent={rewound}
            />
          </div>
          <div className="flex items-center pl-11.5">
            <div className="min-w-0 flex-1">{player(orientation)}</div>
            <button
              type="button"
              aria-label={t('Virar o tabuleiro', 'Flip the board')}
              title={t('Virar o tabuleiro', 'Flip the board')}
              onClick={() => setFlipped(!flipped)}
              className="-mr-1.5 grid h-8 w-9 place-items-center rounded-md text-muted -outline-offset-2 hover:text-ink"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
              >
                <path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" />
              </svg>
            </button>
          </div>
        </div>

        <div className="sheet grid min-h-0 content-start lg:grid-rows-[auto_minmax(0,1fr)]">
          <div className="border-line px-4 pt-3 pb-2 max-lg:order-last max-lg:border-t lg:border-b">
            <ResultTable game={game} review={review} />
            <div className="mt-1 flex items-baseline justify-between gap-4 text-sm">
              <p className="text-muted">{details}</p>
              {review && (
                <ShareMove
                  game={game}
                  review={review}
                  ply={ply}
                  className="-mr-2 ml-auto shrink-0 lg:min-h-7 lg:py-0"
                />
              )}
              <Button
                variant="ghost"
                className="-mr-2 shrink-0 lg:min-h-7 lg:py-0"
                onClick={() => exportPgn(game, review)}
              >
                {t('Exportar PGN', 'Export PGN')}
              </Button>
            </div>
          </div>
          <div className="grid min-h-0 lg:grid-cols-[minmax(0,1fr)_clamp(12.25rem,18vw,17rem)]">
            {/* O comentário tem altura fixa: trocar de lance não empurra as alternativas. */}
            <div
              className={`grid min-h-0 gap-3 p-4 lg:pr-3 ${step ? 'content-start lg:grid-rows-[auto_minmax(0,15rem)_auto]' : reviewed ? 'lg:grid-rows-[minmax(0,15rem)_auto_1fr]' : 'lg:grid-rows-[minmax(0,1fr)]'}`}
            >
              {variation && step ? (
                <VariationPanel
                  variation={variation}
                  step={step}
                  live={live}
                  over={over}
                  onSelect={(at) => goInVariation(variation.base + at)}
                  onPreview={setPreview}
                  onPlay={({ uci }) => {
                    play({ ...squares(uci), promotion: uci[4] as BoardMove['promotion'] });
                  }}
                />
              ) : (
                <>
                  <div className="-mr-2 min-h-0 overflow-y-auto overscroll-contain pr-2">
                    {reviewed ? (
                      <CoachMessage
                        title={moveLabel(reviewed)}
                        quality={reviewed.quality}
                        comment={reviewed.comment}
                        score={reviewed.scoreAfter}
                        tip={reviewed.tip}
                      />
                    ) : review ? (
                      <div className="grid gap-5">
                        <CoachMessage title={t('Resumo', 'Summary')} comment={review.summary} />
                        <Tips
                          title={
                            userSide
                              ? t('Para a próxima', 'For next time')
                              : t('Para as brancas', 'For white')
                          }
                          tips={review.tips[side]}
                        />
                        <p className="text-sm text-muted">{tryIt}</p>
                      </div>
                    ) : job ? (
                      <CoachMessage
                        title={t('Analisando a partida', 'Analyzing the game')}
                        comment={t(
                          'Já dá para passar os lances no tabuleiro. Se você for para outra tela, a análise continua.',
                          'You can already step through the moves. If you go to another screen, the analysis keeps going.',
                        )}
                        actions={cancel}
                      />
                    ) : (
                      failure || (
                        <Notice
                          kind="empty"
                          title={t('Análise cancelada', 'Analysis canceled')}
                          action={
                            <Button
                              variant="primary"
                              onClick={() => analyzeNow(game, settings.depth)}
                            >
                              {t('Analisar esta partida', 'Analyze this game')}
                            </Button>
                          }
                        >
                          {t(
                            'Os lances continuam aí para rever no tabuleiro.',
                            'The moves are still there to step through on the board.',
                          )}
                        </Notice>
                      )
                    )}
                  </div>
                  {reviewed && (
                    <div>
                      <h2 className="mb-0.5 font-sans text-sm text-muted">
                        {isError(reviewed.quality) || reviewed.quality === 'inaccuracy'
                          ? t('Melhor era', 'Better was')
                          : t('Também dava', 'Also playable')}
                      </h2>
                      <AlternativesList
                        alternatives={options}
                        selectedUci={pinned?.uci}
                        onPreview={setPreview}
                        onSelect={setPinned}
                      />
                      <p className="mt-2 text-sm text-muted">{tryIt}</p>
                    </div>
                  )}
                </>
              )}
            </div>
            <section
              aria-label={t('Lances', 'Moves')}
              className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto] border-line max-lg:h-96 max-lg:border-t lg:border-l"
            >
              <div className="min-h-0 py-2 pr-1 pl-2">
                <MoveList moves={moves} currentPly={shownPly} onSelectPly={go} />
              </div>
              <div className="border-t border-line p-2">
                <Link
                  to={`/coach?fen=${encodeURIComponent(fen)}&cor=${side}`}
                  viewTransition
                  className={`${buttonClass()} w-full px-2! text-sm ${over ? 'invisible' : ''}`}
                >
                  {t('Jogar daqui contra o coach', 'Play the coach from here')}
                </Link>
              </div>
            </section>
          </div>
        </div>

        {/* Linha do tempo: os botões, o gráfico e o progresso da análise são a mesma peça. */}
        <div className="z-30 grid gap-2 bg-ground max-lg:sticky max-lg:bottom-0 max-lg:-mx-1 max-lg:px-1 max-lg:py-2 max-sm:[--chart-height:2.75rem] sm:grid-cols-[13.5rem_minmax(0,1fr)] sm:gap-4 lg:col-span-2">
          <div className="grid max-sm:order-last">
            <div
              className={`grid gap-1.5 sm:content-center ${variation ? 'max-sm:grid-cols-[7rem_minmax(0,1fr)]' : ''}`}
            >
              <MoveNavigator
                ply={variation ? variation.base + variation.at : ply}
                total={variation ? variation.base + variation.moves.length : moves.length}
                onChange={goInVariation}
                errors={variation ? [] : errors}
              />
              {variation && (
                <Button
                  variant="primary"
                  className="px-3! whitespace-nowrap"
                  onClick={() => go(ply)}
                >
                  {t('Voltar à partida', 'Back to the game')}
                </Button>
              )}
            </div>
          </div>
          {review && !job ? (
            <AdvantageChart
              review={review}
              currentPly={shownPly}
              onSelectPly={go}
              reveal={watched}
            />
          ) : (
            <AnalysisTimeline done={job?.done ?? 0} total={job?.total || moves.length + 1} />
          )}
        </div>
      </div>

      {review && (
        <div className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)]">
          <div className="grid gap-3">
            <QualityTable players={players} counts={review.counts} />
            <p className="text-sm text-muted">
              {t(
                'O rating estimado vem só dos lances desta partida. A faixa ao lado dele é o erro típico da conta.',
                'The estimated rating comes only from the moves in this game. The range next to it is how far off it usually is.',
              )}
            </p>
          </div>
          <div className="grid gap-6">
            <Tips
              title={
                userSide
                  ? t(`Para ${players[otherSide(side)]}`, `For ${players[otherSide(side)]}`)
                  : t('Para as pretas', 'For black')
              }
              tips={review.tips[otherSide(side)]}
            />
            <GameInText review={review} />
            {!job && failure}
            {job ? cancel : <Reanalyze depth={settings.depth} onStart={reanalyze} />}
          </div>
        </div>
      )}
    </div>
  );
}

function Tips({ title, tips }: { title: string; tips: Localized[] }) {
  if (tips.length === 0) return null;
  return (
    <section className="grid gap-2">
      <h2 className="text-lg">{title}</h2>
      <ul className="grid max-w-[34rem] gap-2">
        {tips.map((tip) => (
          <li key={tip.pt}>{figurine(t(tip))}</li>
        ))}
      </ul>
    </section>
  );
}

function Reanalyze({ depth, onStart }: { depth: number; onStart: (depth: number) => void }) {
  const [value, setValue] = useState(String(depth));
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Select
        label={t('Profundidade da análise', 'Analysis depth')}
        options={[
          { value: '12', label: t('Rápida', 'Quick') },
          { value: '14', label: t('Normal', 'Normal') },
          { value: '18', label: t('Profunda (demora mais)', 'Deep (takes longer)') },
        ]}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="min-w-52"
      />
      <Button onClick={() => onStart(Number(value))}>
        {t('Analisar de novo', 'Analyze again')}
      </Button>
    </div>
  );
}
