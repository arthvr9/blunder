import { Chess, type Square } from 'chess.js';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';

import { t, useLang } from '@/i18n';
import type { Color, MoveQuality } from '@/types';

import { Arrow } from './Arrow';
import { cellOf, flightTime, movePieces, squareAt } from './boardPieces';
import { QUALITY } from './notation';
import { Piece } from './Piece';
import { PromotionDialog, type PromotionPiece } from './PromotionDialog';
import { QualityMark } from './QualityMark';
import { sideName } from './score';
import { playSound, soundFor } from './sound';

export type BoardMove = { from: string; to: string; promotion?: PromotionPiece };
export type BoardArrow = { from: string; to: string; tone?: MoveQuality };

type BoardProps = {
  fen: string;
  orientation?: Color;
  /** Só recebe lances legais. Devolva false para recusar. */
  onMove?: (move: BoardMove) => boolean;
  interactive?: boolean;
  lastMove?: { from: string; to: string } | null;
  /** Põe o selo na casa de destino e pinta o último lance quando ele não é comum. */
  quality?: MoveQuality | null;
  arrows?: BoardArrow[];
  /** Casas a destacar, por exemplo a peça de uma dica. */
  highlights?: string[];
  /** Mudanças de posição que não são um lance, como a prévia de uma alternativa. */
  silent?: boolean;
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
// a8 é clara: escuras são as casas em que coluna + fileira dá ímpar.
const DARK_SQUARES = Array.from({ length: 32 }, (_, index) => {
  const row = index >> 2;
  return `M${(index % 4) * 2 + ((row + 1) % 2)} ${row}h1v1h-1z`;
}).join('');
const DRAG_THRESHOLD = 6;

const wantsMotion = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const pieceNames = () => ({
  k: t('rei', 'king'),
  q: t('dama', 'queen'),
  r: t('torre', 'rook'),
  b: t('bispo', 'bishop'),
  n: t('cavalo', 'knight'),
  p: t('peão', 'pawn'),
});

function describePieces(chess: Chess, color: Color): string {
  const names = pieceNames();
  return chess
    .board()
    .flat()
    .filter((piece) => piece?.color === color)
    .map((piece) => piece && `${names[piece.type]} ${piece.square}`)
    .join(', ');
}

function Coordinates({ labels, axis }: { labels: string[]; axis: 'files' | 'ranks' }) {
  return (
    <div
      aria-hidden
      className={`flex text-xs leading-none font-semibold text-muted ${axis === 'files' ? 'col-start-2 items-end' : 'flex-col'}`}
    >
      {labels.map((label) => (
        <span
          key={label}
          className={`grid flex-1 ${axis === 'files' ? 'justify-items-center' : 'items-center'}`}
        >
          {label}
        </span>
      ))}
    </div>
  );
}

export function Board({
  fen,
  orientation = 'w',
  onMove,
  interactive = false,
  lastMove,
  quality,
  arrows = [],
  highlights = [],
  silent = false,
}: BoardProps) {
  useLang();
  const board = useRef<HTMLDivElement>(null);
  // Guardar o FEN junto descarta a seleção sozinha quando a posição muda.
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null);
  const [promotion, setPromotion] = useState<{ fen: string; from: string; to: string } | null>(
    null,
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const drag = useRef<{ from: Square; piece: HTMLElement; x: number; y: number; far: boolean }>(
    null,
  );

  // Setas do usuário, feitas com o botão direito. Valem só para a posição em que nasceram.
  const [drawn, setDrawn] = useState<{ fen: string; arrows: BoardArrow[] }>({ fen, arrows: [] });
  const [drawing, setDrawing] = useState<{ from: Square; to: Square | null } | null>(null);
  const userArrows = drawn.fen === fen ? drawn.arrows : [];

  const [stage, setStage] = useState(() => ({ fen, pieces: movePieces([], fen) }));
  if (stage.fen !== fen) {
    setStage({ fen, pieces: movePieces(stage.pieces, fen, lastMove, wantsMotion()) });
  }
  const landing = flightTime(stage.pieces);

  const chess = useMemo(() => new Chess(fen), [fen]);
  // Durante a prévia a posição ouvida não muda: voltar dela também fica em silêncio.
  const heardFen = useRef(fen);
  useEffect(() => {
    if (silent || heardFen.current === fen) return;
    const before = heardFen.current;
    heardFen.current = fen;
    // O som é o do pouso. Segurando a seta, só o último lance chega a pousar.
    const timer = setTimeout(() => playSound(soundFor(before, fen, lastMove)), landing);
    return () => clearTimeout(timer);
    // lastMove acompanha o fen; como objeto novo a cada render, reiniciaria o relógio à toa.
  }, [fen, silent]);

  const moves = useMemo(
    () => (interactive ? chess.moves({ verbose: true }) : []),
    [chess, interactive],
  );
  const turn = chess.turn();
  const checkedKing = chess.inCheck() ? chess.findPiece({ type: 'k', color: turn })[0] : undefined;
  const selected = interactive && selection?.fen === fen ? selection.square : null;
  const targets = moves.filter((move) => move.from === selected);
  const targetSquares = [...new Set(targets.map(({ to }) => to))];
  const pendingPromotion = promotion?.fen === fen ? promotion : null;
  const flipped = orientation === 'b';

  const place = (square: string) => {
    const { col, row } = cellOf(square);
    const [x, y] = flipped ? [7 - col, 7 - row] : [col, row];
    return { transform: `translate(${x * 100}%, ${y * 100}%)` };
  };

  const squareUnder = (event: PointerEvent): Square | null => {
    const box = board.current?.getBoundingClientRect();
    if (!box) return null;
    const col = Math.floor(((event.clientX - box.left) / box.width) * 8);
    const row = Math.floor(((event.clientY - box.top) / box.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return flipped ? squareAt(7 - col, 7 - row) : squareAt(col, row);
  };

  /** true quando o lance foi aceito e a peça pode ficar na casa nova. */
  const play = (from: string, to: string): boolean => {
    const move = moves.find((candidate) => candidate.from === from && candidate.to === to);
    if (!move) return false;
    setSelection(null);
    if (move.promotion) {
      setPromotion({ fen, from, to });
      return false;
    }
    return onMove?.({ from, to }) ?? false;
  };

  /** Repetir uma seta apaga a que já existia. */
  const toggleArrow = (from: string, to: string) => {
    const others = userArrows.filter((arrow) => arrow.from !== from || arrow.to !== to);
    const isNew = others.length === userArrows.length;
    setDrawn({ fen, arrows: isNew ? [...others, { from, to }] : others });
  };

  const press = (event: PointerEvent) => {
    if (!event.isPrimary) return;
    const square = squareUnder(event);
    if (!square) return;
    if (event.button === 2) {
      setDrawing({ from: square, to: null });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    if (userArrows.length > 0) setDrawn({ fen, arrows: [] });
    if (!interactive) return;
    if (selected && targetSquares.includes(square)) {
      play(selected, square);
      return;
    }
    if (chess.get(square)?.color !== turn) {
      setSelection(null);
      return;
    }
    // Pegar de novo a peça já escolhida solta a escolha, mas só se ela não for arrastada.
    setSelection(square === selected ? null : { fen, square });
    const piece = board.current?.querySelector<HTMLElement>(`[data-piece="${square}"]`);
    if (!piece) return;
    drag.current = { from: square, piece, x: event.clientX, y: event.clientY, far: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const pull = (event: PointerEvent) => {
    if (drawing) {
      const to = squareUnder(event);
      if (to !== drawing.to) setDrawing({ ...drawing, to });
      return;
    }
    const held = drag.current;
    if (!held) return;
    const [x, y] = [event.clientX - held.x, event.clientY - held.y];
    if (!held.far) {
      if (Math.hypot(x, y) < DRAG_THRESHOLD) return;
      held.far = true;
      held.piece.style.zIndex = '30';
      setSelection({ fen, square: held.from });
    }
    held.piece.style.translate = `${x}px ${y}px`;
    const square = squareUnder(event);
    setHovered(square && targetSquares.includes(square) ? square : null);
  };

  const release = (event: PointerEvent) => {
    if (drawing) {
      setDrawing(null);
      const to = event.type === 'pointerup' ? squareUnder(event) : null;
      if (to && to !== drawing.from) toggleArrow(drawing.from, to);
      return;
    }
    const held = drag.current;
    drag.current = null;
    if (!held?.far) return;
    setHovered(null);
    const { piece, from } = held;
    const to = event.type === 'pointerup' ? squareUnder(event) : null;
    const offset = piece.style.translate;
    piece.style.translate = '';
    piece.style.zIndex = '';
    if (to && play(from, to)) {
      // A peça já está na mão do usuário sobre a casa: chega sem voar de novo.
      setStage((now) => ({
        ...now,
        pieces: now.pieces
          .filter(({ square, gone }) => gone || square !== to)
          .map((other) => (other.square === from ? { ...other, square: to, ms: 0 } : other)),
      }));
    } else if (wantsMotion()) {
      piece.animate([{ translate: offset }, { translate: '0 0' }], {
        duration: 160,
        easing: 'cubic-bezier(0.22, 0.75, 0.25, 1)',
      });
    }
  };

  const tint = quality && !QUALITY[quality].quiet ? QUALITY[quality].color : 'var(--color-last)';
  const cell = 'pointer-events-none absolute top-0 left-0 size-[12.5%]';

  return (
    <div
      role="group"
      aria-label={t('Tabuleiro', 'Board')}
      className="grid w-full max-w-[calc(max(16rem,100dvh-var(--board-room,8rem))+1rem)] grid-cols-[1rem_minmax(0,1fr)] grid-rows-[auto_1.25rem]"
    >
      <p className="sr-only">
        {t(`Vez das ${sideName(turn)}`, `${sideName(turn)} to move`)}
        {checkedKing && t(', em xeque', ', in check')}.{' '}
        {`${t('Brancas', 'White')}: ${describePieces(chess, 'w')}. `}
        {`${t('Pretas', 'Black')}: ${describePieces(chess, 'b')}.`}
      </p>
      <Coordinates labels={flipped ? RANKS.toReversed() : RANKS} axis="ranks" />
      <div
        ref={board}
        aria-hidden
        onPointerDown={press}
        onPointerMove={pull}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(event) => event.preventDefault()}
        className={`@container relative isolate aspect-square bg-board-light select-none ${interactive ? 'touch-none' : ''}`}
      >
        <svg viewBox="0 0 8 8" className="absolute inset-0 size-full" shapeRendering="crispEdges">
          <path d={DARK_SQUARES} className="fill-board-dark" />
        </svg>
        {lastMove &&
          [lastMove.from, lastMove.to].map((square) => (
            <span
              key={square}
              className={`${cell} opacity-60`}
              style={{ ...place(square), background: tint }}
            />
          ))}
        {checkedKing && (
          <span className={cell} style={place(checkedKing)}>
            <span className="absolute inset-0 border-[max(3px,0.8cqi)] border-blunder" />
          </span>
        )}
        {[...new Set([selected, hovered, ...highlights])].map(
          (square) =>
            square && (
              <span
                key={square}
                className={`${cell} border-[max(3px,0.7cqi)] border-focus bg-focus/35`}
                style={place(square)}
              />
            ),
        )}
        {/* Virar o tabuleiro troca a camada inteira: as peças não atravessam o tabuleiro. */}
        <div key={orientation} className="contents">
          {stage.pieces.map(({ id, color, type, square, ms, gone }) => (
            <div
              key={id}
              data-piece={gone ? undefined : square}
              className={`absolute top-0 left-0 size-[12.5%] transition-transform ease-land will-change-transform ${gone ? 'z-0' : ms > 0 ? 'z-20' : 'z-10'} ${interactive && color === turn ? 'cursor-grab active:cursor-grabbing' : ''}`}
              style={{ ...place(square), transitionDuration: `${ms}ms` }}
            >
              <div
                className="size-full"
                style={gone ? { animation: `captured ${ms}ms ease-in forwards` } : undefined}
              >
                <Piece color={color} type={type} />
              </div>
            </div>
          ))}
        </div>
        {targetSquares.map((square) => (
          <span key={square} className={`${cell} z-20`} style={place(square)}>
            <span
              className={`absolute rounded-full ${chess.get(square) ? 'inset-[4%] border-[max(3px,0.8cqi)] border-ebony/60' : 'inset-[36%] bg-ebony/55'}`}
            />
          </span>
        ))}
        {arrows.length > 0 && (
          <svg viewBox="0 0 8 8" className="pointer-events-none absolute inset-0 z-20 size-full">
            {arrows.map(({ from, to, tone = 'best' }) => (
              <Arrow
                key={`${fen}${from}${to}${orientation}`}
                from={from}
                to={to}
                color={QUALITY[tone].color}
                flipped={flipped}
              />
            ))}
          </svg>
        )}
        {(userArrows.length > 0 || drawing) && (
          <svg
            viewBox="0 0 8 8"
            className="pointer-events-none absolute inset-0 z-20 size-full opacity-85 [&_path]:animate-none"
          >
            {[...userArrows, ...(drawing ? [drawing] : [])].map(
              ({ from, to }, index) =>
                to &&
                to !== from && (
                  <Arrow
                    key={index}
                    from={from}
                    to={to}
                    color="var(--color-focus)"
                    flipped={flipped}
                  />
                ),
            )}
          </svg>
        )}
        {quality && lastMove && (
          <span
            key={fen}
            className={`${cell} z-20`}
            style={{ ...place(lastMove.to), '--land': `${landing}ms` }}
          >
            <QualityMark
              quality={quality}
              className="landing absolute -top-[14%] -right-[14%] size-[42%] ring-2 ring-ebony"
            />
          </span>
        )}
      </div>
      <Coordinates labels={flipped ? FILES.toReversed() : FILES} axis="files" />
      <PromotionDialog
        open={pendingPromotion !== null}
        color={turn}
        onClose={() => setPromotion(null)}
        onChoose={(piece) => {
          if (pendingPromotion) {
            onMove?.({ from: pendingPromotion.from, to: pendingPromotion.to, promotion: piece });
          }
          setPromotion(null);
        }}
      />
    </div>
  );
}
