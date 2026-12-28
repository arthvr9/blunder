import { t, useLang } from '@/i18n';
import type { Color } from '@/types';

import { Piece } from './Piece';
import { Dialog } from './ui/Dialog';

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

type PromotionDialogProps = {
  open: boolean;
  color: Color;
  onChoose: (piece: PromotionPiece) => void;
  onClose: () => void;
};

export function PromotionDialog({ open, color, onChoose, onClose }: PromotionDialogProps) {
  useLang();
  const pieces: { piece: PromotionPiece; label: string }[] = [
    { piece: 'q', label: t('Dama', 'Queen') },
    { piece: 'n', label: t('Cavalo', 'Knight') },
    { piece: 'r', label: t('Torre', 'Rook') },
    { piece: 'b', label: t('Bispo', 'Bishop') },
  ];
  return (
    <Dialog open={open} title={t('O peão vira', 'Promote to')} onClose={onClose}>
      <div className="grid grid-cols-4 gap-1">
        {pieces.map(({ piece, label }) => (
          <button
            key={piece}
            type="button"
            onClick={() => onChoose(piece)}
            className="grid justify-items-center gap-1 rounded-md bg-board-dark p-2 font-semibold text-ebony hover:bg-board-light"
          >
            <Piece color={color} type={piece} className="w-full max-w-20" />
            {label}
          </button>
        ))}
      </div>
    </Dialog>
  );
}
