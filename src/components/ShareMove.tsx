import { useEffect, useRef, useState } from 'react';

import { encodeShare } from '@/data/share';
import { t, useLang } from '@/i18n';
import { useLook } from '@/theme';
import { isError, type Color, type Game, type GameReview, type MoveReview } from '@/types';

import { figurine, moveLabel, QUALITY } from './notation';
import { Piece } from './Piece';
import { QualityMark } from './QualityMark';
import { drawShareImage, IMAGE } from './shareImage';
import { Button } from './ui/Button';
import { Dialog } from './ui/Dialog';
import { Field } from './ui/Field';

/** No Resumo não há lance aberto: vai o mais bonito ou, sem nenhum, o erro que mais custou. */
function highlight(moves: MoveReview[]): MoveReview | undefined {
  const loss = ({ winBefore, winAfter }: MoveReview) => winBefore - winAfter;
  return (
    moves.find(({ quality }) => quality === 'brilliant') ??
    moves.find(({ quality }) => quality === 'great') ??
    moves.filter(({ quality }) => isError(quality)).sort((a, b) => loss(b) - loss(a))[0] ??
    moves.at(-1)
  );
}

const COLORS: Color[] = ['w', 'b'];
const TYPES = ['k', 'q', 'r', 'b', 'n', 'p'] as const;

function ShareCard({ game, move }: { game: Game; move: MoveReview }) {
  const lang = useLang();
  const look = useLook();
  const art = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState<'yes' | 'refused' | null>(null);
  const { label, color, quiet } = QUALITY[move.quality];
  const title = moveLabel(move);
  const comment = figurine(t(move.comment));
  const players = `${game.white.username} × ${game.black.username}`;

  useEffect(() => {
    let url = '';
    let gone = false;
    const holder = art.current;
    const page = getComputedStyle(document.documentElement);
    const token = quiet ? '--color-last' : color.slice(4, -1);
    if (!holder) return;
    drawShareImage({
      fen: move.fenAfter,
      move: { from: move.uci.slice(0, 2), to: move.uci.slice(2, 4) },
      flipped: move.color === 'b',
      tint: page.getPropertyValue(token).trim(),
      art: holder,
      sheet: holder,
      title,
      label,
      comment,
      players,
    }).then(
      (blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        const name = `blunder-${move.ply}-${move.san.replace(/[^\w-]/g, '')}.png`;
        setImage({ file: new File([blob], name, { type: 'image/png' }), url });
      },
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
      URL.revokeObjectURL(url);
    };
  }, [move, lang, look]);

  useEffect(() => {
    void encodeShare(game, move.ply).then((data) => setLink(`${location.origin}/ver#${data}`));
  }, [game, move]);

  const canShare = image && navigator.canShare?.({ files: [image.file] });
  return (
    <div className="grid gap-4">
      {/* Fora da vista, mas desenhados: a imagem copia as peças e o selo daqui. */}
      <div ref={art} aria-hidden className="pointer-events-none absolute size-0 overflow-hidden">
        {COLORS.flatMap((side) =>
          TYPES.map((type) => (
            <span key={side + type} data-share={side + type}>
              <Piece color={side} type={type} className="size-8" />
            </span>
          )),
        )}
        <span data-share="mark">
          <QualityMark quality={move.quality} />
        </span>
      </div>
      {failed ? (
        <p role="alert" className="text-danger">
          {t(
            'Não deu para montar a imagem neste navegador. O link funciona.',
            'Couldn’t make the image in this browser. The link still works.',
          )}
        </p>
      ) : (
        <div
          className="mx-auto w-full max-w-[min(20rem,45dvh)] rounded-sm bg-raised ring-1 ring-edge"
          style={{ aspectRatio: `${IMAGE.width} / ${IMAGE.height}` }}
        >
          {image && (
            <img
              src={image.url}
              alt={`${title}, ${label}. ${comment}`}
              className="size-full rounded-sm"
            />
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {canShare && (
          <Button
            variant="primary"
            onClick={() =>
              // Fechar a folha de compartilhar também rejeita: não é erro.
              void navigator.share({ files: [image.file], text: link }).catch(() => {})
            }
          >
            {t('Compartilhar', 'Share')}
          </Button>
        )}
        <Button
          variant={canShare ? 'secondary' : 'primary'}
          disabled={!image}
          onClick={() => {
            if (!image) return;
            const anchor = document.createElement('a');
            anchor.href = image.url;
            anchor.download = image.file.name;
            anchor.click();
          }}
        >
          {t('Baixar imagem', 'Download image')}
        </Button>
        <Button
          disabled={!link}
          onClick={() =>
            void Promise.resolve(navigator.clipboard?.writeText(link) ?? Promise.reject()).then(
              () => setCopied('yes'),
              () => setCopied('refused'),
            )
          }
        >
          {t('Copiar link', 'Copy link')}
        </Button>
      </div>
      {copied === 'refused' ? (
        <Field
          label={t('Copie o link daqui', 'Copy the link from here')}
          readOnly
          value={link}
          onFocus={(event) => event.target.select()}
        />
      ) : (
        <p role="status" className="text-sm text-muted">
          {copied
            ? t('Link copiado.', 'Link copied.')
            : t(
                'O link leva a partida inteira dentro dele, com os nomes dos jogadores.',
                'The link carries the whole game inside it, including the players’ names.',
              )}
        </p>
      )}
    </div>
  );
}

type ShareMoveProps = {
  game: Game;
  review: GameReview;
  /** Lance aberto; 0 é o Resumo, que propõe o destaque da partida. */
  ply: number;
  className?: string;
};

/** Botão que abre a imagem e o link de um lance. */
export function ShareMove({ game, review, ply, className }: ShareMoveProps) {
  useLang();
  const [open, setOpen] = useState(false);
  const move = review.moves[ply - 1] ?? highlight(review.moves);
  if (!move) return null;
  return (
    <>
      <Button variant="ghost" className={className} onClick={() => setOpen(true)}>
        {t('Compartilhar', 'Share')}
      </Button>
      <Dialog
        open={open}
        title={t(`Compartilhar ${moveLabel(move)}`, `Share ${moveLabel(move)}`)}
        onClose={() => setOpen(false)}
      >
        <ShareCard game={game} move={move} />
      </Dialog>
    </>
  );
}
