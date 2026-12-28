import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { gameFromPgn, saveGame } from '@/data';
import { errorText, t, useLang, type Localized } from '@/i18n';

export function PastePgn() {
  useLang();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<Localized | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const game = gameFromPgn(String(new FormData(event.currentTarget).get('pgn')));
      await saveGame(game);
      client.setQueryData(['game', game.id], game);
      await navigate(`/partida/${game.id}`, { viewTransition: true });
    } catch (problem) {
      setError(errorText(problem));
    }
  };

  return (
    <>
      <Button
        variant="ghost"
        className="first:-ml-2"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        {t('Colar PGN', 'Paste a PGN')}
      </Button>
      <Dialog open={open} title={t('Colar PGN', 'Paste a PGN')} onClose={() => setOpen(false)}>
        <form onSubmit={(event) => void submit(event)} className="grid justify-items-start gap-4">
          <Field
            label={t('Lances da partida', 'Game moves')}
            name="pgn"
            multiline
            data-autofocus
            rows={8}
            placeholder="1. e4 e5 2. Nf3 …"
            hint={t(
              'No chess.com, abra a partida e copie o PGN em Compartilhar.',
              'On chess.com, open the game and copy the PGN from Share.',
            )}
            error={error && t(error)}
            spellCheck={false}
            className="w-full"
          />
          <Button type="submit" variant="primary">
            {t('Analisar partida', 'Analyze game')}
          </Button>
        </form>
      </Dialog>
    </>
  );
}
