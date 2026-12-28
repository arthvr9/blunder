import { Chess } from 'chess.js';
import { useState, type FormEvent } from 'react';

import type { BoardMove } from './Board';
import { Button } from './ui/Button';
import { Field } from './ui/Field';

type MoveInputProps = {
  fen: string;
  onMove: (move: BoardMove) => boolean;
  disabled?: boolean;
};

/** Caminho por teclado para jogar: aceita SAN ("Nf3") ou casas ("g1f3"). */
export function MoveInput({ fen, onMove, disabled = false }: MoveInputProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<{ fen: string; text: string } | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const typed = text.trim();
    if (!typed) return;
    try {
      const { from, to, promotion } = new Chess(fen).move(typed.replaceAll('0', 'O'), {
        strict: false,
      });
      const piece =
        promotion === 'q' || promotion === 'r' || promotion === 'b' || promotion === 'n'
          ? { promotion }
          : {};
      if (!onMove({ from, to, ...piece })) {
        setError({ fen, text: 'Este lance não foi aceito agora.' });
        return;
      }
      setText('');
      setError(null);
    } catch {
      setError({ fen, text: `"${typed}" não é um lance legal nesta posição.` });
    }
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-[1fr_auto] items-start gap-2">
      <Field
        label="Digitar o lance"
        hint="Peças em inglês: K rei, Q dama, R torre, B bispo, N cavalo."
        placeholder="Nf3, exd5, O-O"
        value={text}
        error={error?.fen === fen ? error.text : null}
        disabled={disabled}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        onChange={(event) => {
          setText(event.target.value);
          setError(null);
        }}
      />
      <Button type="submit" disabled={disabled} className="mt-[1.95rem]">
        Jogar
      </Button>
    </form>
  );
}
