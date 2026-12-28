import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { fetchMonths, saveSettings } from '@/data';
import { both, errorText, t, useLang, type Localized } from '@/i18n';

type UserFormProps = { username: string | null; onDone?: () => void };

export function UserForm({ username, onDone }: UserFormProps) {
  useLang();
  const client = useQueryClient();
  const [error, setError] = useState<Localized | null>(null);
  const [searching, setSearching] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('username')).trim();
    if (!name) {
      return setError(both('Digite seu usuário do chess.com.', 'Type your chess.com username.'));
    }
    setError(null);
    setSearching(true);
    try {
      // Só lembra o usuário depois que o chess.com confirma que ele existe.
      await client.fetchQuery({ queryKey: ['months', name], queryFn: () => fetchMonths(name) });
      client.setQueryData(['settings'], await saveSettings({ username: name }));
      void client.invalidateQueries({ queryKey: ['games', name] });
      onDone?.();
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setSearching(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="grid max-w-md justify-items-start gap-3"
    >
      <Field
        label={t('Usuário do chess.com', 'Chess.com username')}
        name="username"
        data-autofocus
        defaultValue={username ?? ''}
        error={error && t(error)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="w-full"
      />
      <Button type="submit" variant="primary" disabled={searching}>
        {searching ? t('Buscando…', 'Searching…') : t('Buscar partidas', 'Find my games')}
      </Button>
    </form>
  );
}
