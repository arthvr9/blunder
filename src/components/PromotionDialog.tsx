import { defaultPieces } from 'react-chessboard';

import type { Color } from '@/types';

import { Dialog } from './ui/Dialog';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

const PIECES: { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: 'Dama' },
  { piece: 'n', label: 'Cavalo' },
  { piece: 'r', label: 'Torre' },
  { piece: 'b', label: 'Bispo' },
];

type PromotionDialogProps = {
  open: boolean;
  color: Color;
  onChoose: (piece: PromotionPiece) => void;
  onClose: () => void;
};

export function PromotionDialog({ open, color, onChoose, onClose }: PromotionDialogProps) {
  return (
    <Dialog open={open} title="Promover o peão a" onClose={onClose}>
      <div className="grid grid-cols-4 gap-2">
        {PIECES.map(({ piece, label }) => (
          <button
            key={piece}
            type="button"
            onClick={() => onChoose(piece)}
            className="grid justify-items-center gap-1 rounded-md bg-board-dark p-2 font-semibold text-ebony hover:bg-board-light"
          >
            <span aria-hidden className="w-full max-w-20">
              {defaultPieces[`${color}${piece.toUpperCase()}`]?.()}
            </span>
            {label}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
