import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Progress } from '@/components/ui/Progress';
import { getSettings, listExercises, recordAttempt } from '@/data';
import type { Exercise } from '@/types';

import { ExerciseView } from './training/ExerciseView';
import { buildSession, type TrainingItem } from './training/session';

const EXERCISES_KEY = ['exercises'];

async function loadTraining() {
  const { username, depth } = await getSettings();
  return { username, depth, items: username ? await listExercises(username) : [] };
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const Heading = () => <h1 className="text-2xl">Treine seus erros</h1>;

function WithHeading({ children }: { children: ReactNode }) {
  return (
    <div className="grid gap-6">
      <Heading />
      {children}
    </div>
  );
}

function Session({ items, depth }: { items: TrainingItem[]; depth: number }) {
  const client = useQueryClient();
  const pending = items.filter(({ progress }) => progress.solvedAt === null);
  // A rodada é fixada no começo: `items` muda a cada tentativa gravada.
  const [round, setRound] = useState<Exercise[]>(() => buildSession(pending));
  const [index, setIndex] = useState(0);
  const [solved, setSolved] = useState(0);

  const attempt = useMutation({
    mutationFn: ({ id, ok }: { id: string; ok: boolean }) => recordAttempt(id, ok),
    networkMode: 'always',
    onSuccess: () => client.invalidateQueries({ queryKey: EXERCISES_KEY }),
  });

  const start = (from: TrainingItem[]) => {
    setRound(buildSession(from));
    setIndex(0);
    setSolved(0);
  };

  const exercise = round[index];
  if (!exercise) {
    return (
      <WithHeading>
        <Notice
          kind="info"
          title={
            round.length === 0
              ? 'Você resolveu todos os seus erros'
              : `Rodada completa: ${solved} de ${plural(round.length, 'resolvido', 'resolvidos')}`
          }
          action={
            <div className="flex flex-wrap gap-2">
              {pending.length > 0 ? (
                <Button variant="primary" onClick={() => start(pending)}>
                  Treinar os pendentes
                </Button>
              ) : (
                <Button variant="primary" onClick={() => start(items)}>
                  Refazer exercícios
                </Button>
              )}
              <Link to="/" className={buttonClass()}>
                Analisar outra partida
              </Link>
            </div>
          }
        >
          {pending.length > 0
            ? `${plural(pending.length, 'erro continua pendente', 'erros continuam pendentes')}.`
            : 'Nenhum erro pendente. Refaça os exercícios para fixar ou analise outra partida.'}
        </Notice>
      </WithHeading>
    );
  }

  return (
    <ExerciseView
      key={exercise.id}
      exercise={exercise}
      depth={depth}
      focusTitle={index > 0}
      header={
        <div className="grid gap-4 max-lg:order-last">
          <Heading />
          <div className="grid gap-1">
            <Progress label="Exercício" done={index + 1} total={round.length} />
            <p className="text-sm text-muted">
              {plural(pending.length, 'erro pendente', 'erros pendentes')} no total
            </p>
          </div>
          {attempt.isError && (
            <Notice kind="error" title="Seu progresso não foi salvo">
              O navegador recusou a gravação. Você pode continuar, mas esta tentativa não conta.
            </Notice>
          )}
        </div>
      }
      onAttempt={(ok) => {
        attempt.mutate({ id: exercise.id, ok });
        if (ok) setSolved(solved + 1);
      }}
      onNext={() => setIndex(index + 1)}
    />
  );
}

function TrainingContent() {
  // gcTime 0: ao voltar para a tela, a rodada nasce de dados novos, e não do cache.
  const training = useQuery({
    queryKey: EXERCISES_KEY,
    queryFn: loadTraining,
    gcTime: 0,
    networkMode: 'always',
  });
  const toGames = (label: string) => (
    <Link to="/" className={buttonClass('primary')}>
      {label}
    </Link>
  );

  if (training.isError) {
    return (
      <WithHeading>
        <Notice
          kind="error"
          title="Não deu para abrir seus exercícios"
          action={<Button onClick={() => void training.refetch()}>Tentar de novo</Button>}
        >
          O navegador não liberou os dados salvos neste computador.
        </Notice>
      </WithHeading>
    );
  }
  if (!training.data) {
    return (
      <WithHeading>
        <Notice kind="loading" title="Procurando seus erros" />
      </WithHeading>
    );
  }

  const { username, depth, items } = training.data;
  if (!username) {
    return (
      <WithHeading>
        <Notice kind="empty" title="Falta dizer quem é você" action={toGames('Ir para Partidas')}>
          Informe seu usuário do chess.com em Partidas e analise um jogo. Seus erros viram exercícios
          aqui.
        </Notice>
      </WithHeading>
    );
  }
  if (items.length === 0) {
    return (
      <WithHeading>
        <Notice
          kind="empty"
          title="Nenhum erro para treinar ainda"
          action={toGames('Analisar uma partida')}
        >
          Analise uma partida de {username}. Os erros que aparecerem nela viram exercícios aqui.
        </Notice>
      </WithHeading>
    );
  }
  return <Session items={items} depth={depth} />;
}

export function TrainingPage() {
  return (
    <>
      <title>Treino | Blunder</title>
      <TrainingContent />
    </>
  );
}
