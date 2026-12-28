import { Chess, type Square } from 'chess.js';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Chessboard, defaultArrowOptions } from 'react-chessboard';

import type { Color, MoveQuality } from '@/types';

import { QUALITY } from './notation';
import { PromotionDialog, type PromotionPiece } from './PromotionDialog';
import { QualityMark } from './QualityMark';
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
  /** Pinta o último lance e põe o selo na casa de destino. */
  quality?: MoveQuality | null;
  arrows?: BoardArrow[];
  /** Casas a destacar, por exemplo a peça de uma dica. */
  highlights?: string[];
  /** Mudanças de posição que não são um lance, como a prévia de uma alternativa. */
  silent?: boolean;
};

const PIECE_NAMES = { k: 'rei', q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peão' };

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const ARROW_OPTIONS = {
  ...defaultArrowOptions,
  arrowWidthDenominator: 5,
  opacity: 1,
  arrowStartOffset: 0.3,
};

function describePieces(chess: Chess, color: Color): string {
  return chess
    .board()
    .flat()
    .filter((piece) => piece?.color === color)
    .map((piece) => piece && `${PIECE_NAMES[piece.type]} ${piece.square}`)
    .join(', ');
}

function Coordinates({ labels, axis }: { labels: string[]; axis: 'files' | 'ranks' }) {
  return (
    <div
      aria-hidden
      className={`flex text-sm leading-none font-semibold ${axis === 'files' ? 'col-start-2 items-end' : 'flex-col'}`}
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
  const id = `tabuleiro-${useId().replace(/\W/g, '')}`;
  const root = useRef<HTMLDivElement>(null);
  // Guardar o FEN junto descarta a seleção sozinha quando a posição muda.
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null);
  const [promotion, setPromotion] = useState<{ fen: string; from: string; to: string } | null>(
    null,
  );

  const chess = useMemo(() => new Chess(fen), [fen]);

  // Durante a prévia a posição ouvida não muda: voltar dela também fica em silêncio.
  const heardFen = useRef(fen);
  useEffect(() => {
    if (silent || heardFen.current === fen) return;
    playSound(soundFor(heardFen.current, fen, lastMove));
    heardFen.current = fen;
  }, [fen, lastMove, silent]);

  const moves = useMemo(
    () => (interactive ? chess.moves({ verbose: true }) : []),
    [chess, interactive],
  );
  const turn = chess.turn();
  const checkedKing = chess.inCheck() ? chess.findPiece({ type: 'k', color: turn })[0] : undefined;
  const selected = interactive && selection?.fen === fen ? selection.square : null;
  const targets = new Set<string>(moves.filter((m) => m.from === selected).map((m) => m.to));
  const pendingPromotion = promotion?.fen === fen ? promotion : null;

  // O dnd-kit põe as 32 peças na ordem do Tab, mas o arraste por teclado dele não serve para
  // xadrez. O caminho por teclado é o MoveInput.
  useEffect(() => {
    const board = root.current;
    if (!board) return;
    const strip = () =>
      board.querySelectorAll('[tabindex="0"]').forEach((el) => el.setAttribute('tabindex', '-1'));
    strip();
    const observer = new MutationObserver(strip);
    observer.observe(board, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const select = (square: string) => {
    const owned = chess.get(square as Square)?.color === turn;
    setSelection(interactive && owned && square !== selected ? { fen, square } : null);
  };

  /** true quando o lance foi aceito e a peça pode ficar na casa nova. */
  const play = (from: string, to: string): boolean => {
    const move = moves.find((m) => m.from === from && m.to === to);
    if (!move) return false;
    setSelection(null);
    if (move.promotion) {
      setPromotion({ fen, from, to });
      return false;
    }
    return onMove?.({ from, to }) ?? false;
  };

  const tint = quality ? QUALITY[quality].color : 'var(--color-focus)';

  return (
    <div
      role="group"
      aria-label="Tabuleiro"
      className="grid w-full max-w-[calc(max(16rem,100dvh-var(--board-room,8rem))+1rem)] grid-cols-[1rem_minmax(0,1fr)] grid-rows-[auto_1.25rem]"
    >
      <p className="sr-only">
        {`${turn === 'w' ? 'Brancas' : 'Pretas'} jogam${checkedKing ? ', em xeque' : ''}. `}
        {`Brancas: ${describePieces(chess, 'w')}. Pretas: ${describePieces(chess, 'b')}.`}
      </p>
      <Coordinates labels={orientation === 'w' ? RANKS : RANKS.toReversed()} axis="ranks" />
      <div
        ref={root}
        aria-hidden
        className={`@container aspect-square overflow-hidden rounded-sm select-none [&_svg:has(marker)]:[filter:drop-shadow(0_0_1px_var(--color-ebony))_drop-shadow(0_0_1px_var(--color-ebony))] ${interactive ? '' : '[&_[data-piece]]:cursor-default! [&_[data-piece]]:touch-auto!'}`}
      >
        <Chessboard
          options={{
            id,
            position: fen,
            boardOrientation: orientation === 'w' ? 'white' : 'black',
            allowDragging: interactive,
            canDragPiece: ({ piece }) => piece.pieceType.startsWith(turn),
            dragActivationDistance: 6,
            allowDrawingArrows: false,
            // Coordenadas próprias, fora das casas: a peça nunca cobre a letra ou o número.
            showNotation: false,
            animationDurationInMs: 180,
            showAnimations: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            lightSquareStyle: { backgroundColor: 'var(--color-board-light)' },
            darkSquareStyle: { backgroundColor: 'var(--color-board-dark)' },
            dropSquareStyle: { boxShadow: 'inset 0 0 0 4px var(--color-focus)' },
            draggingPieceStyle: { transform: 'scale(1.1)' },
            arrows: arrows.map(({ from, to, tone = 'best' }) => ({
              startSquare: from,
              endSquare: to,
              color: QUALITY[tone].color,
            })),
            arrowOptions: ARROW_OPTIONS,
            onSquareClick: ({ square }) => {
              if (!interactive) return;
              if (selected && targets.has(square)) play(selected, square);
              else select(square);
            },
            onPieceDrag: ({ square }) => square && setSelection({ fen, square }),
            onPieceDrop: ({ sourceSquare, targetSquare }) =>
              targetSquare !== null && play(sourceSquare, targetSquare),
            squareRenderer: ({ piece, square, children }) => {
              const moved = square === lastMove?.from || square === lastMove?.to;
              return (
                <div className="relative size-full">
                  {moved && (
                    <span className="absolute inset-0 opacity-55" style={{ background: tint }} />
                  )}
                  {square === checkedKing && (
                    <span className="absolute inset-0 bg-[radial-gradient(circle,var(--color-blunder)_35%,transparent_75%)]" />
                  )}
                  {(square === selected || highlights.includes(square)) && (
                    <span className="absolute inset-0 border-[length:max(3px,0.7cqi)] border-focus bg-focus/35" />
                  )}
                  <div className="relative size-full">{children}</div>
                  {targets.has(square) && (
                    <span
                      className={`pointer-events-none absolute rounded-full ${piece ? 'inset-[4%] border-[length:max(3px,0.8cqi)] border-ebony/60' : 'inset-[35%] bg-ebony/60'}`}
                    />
                  )}
                  {quality && square === lastMove?.to && (
                    <QualityMark
                      quality={quality}
                      className="absolute top-[3%] right-[3%] z-20 size-[38%] text-[length:2.7cqi] ring-2 ring-ebony"
                    />
                  )}
                </div>
              );
            },
          }}
        />
      </div>
      <Coordinates labels={orientation === 'w' ? FILES : FILES.toReversed()} axis="files" />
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
