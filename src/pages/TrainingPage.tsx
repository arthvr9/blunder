import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Button, buttonClass } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { getSettings, listExercises, recordAttempt } from '@/data';
import { t, useLang } from '@/i18n';
import type { Exercise } from '@/types';

import { ExerciseView } from './training/ExerciseView';
import { RoundSummary } from './training/RoundSummary';
import { RoundTimeline } from './training/RoundTimeline';
import { buildSession, type TrainingItem } from './training/session';

const EXERCISES_KEY = ['exercises'];

async function loadTraining() {
  const { username, depth } = await getSettings();
  return { username, depth, items: username ? await listExercises(username) : [] };
}

type SessionProps = { items: TrainingItem[]; username: string; depth: number };

function Session({ items, username, depth }: SessionProps) {
  useLang();
  const client = useQueryClient();
  const pending = items.filter(({ progress }) => progress.solvedAt === null);
  // A rodada é fixada no começo: `items` muda a cada tentativa gravada.
  const [round, setRound] = useState<Exercise[]>(() => buildSession(pending));
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<Record<string, boolean>>({});

  const attempt = useMutation({
    mutationFn: ({ id, ok }: { id: string; ok: boolean }) => recordAttempt(id, ok),
    networkMode: 'always',
    onSuccess: () => client.invalidateQueries({ queryKey: EXERCISES_KEY }),
  });

  const start = (from: TrainingItem[]) => {
    setRound(buildSession(from));
    setIndex(0);
    setResults({});
  };

  const exercise = round[index];
  if (!exercise) {
    const left = pending.length;
    const actions = (
      <>
        <Button autoFocus variant="primary" onClick={() => start(left > 0 ? pending : items)}>
          {left > 0
            ? t('Mais uma rodada', 'Another round')
            : t('Refazer exercícios', 'Redo exercises')}
        </Button>
        <Link to="/" viewTransition className={buttonClass()}>
          {t('Analisar outra partida', 'Analyze another game')}
        </Link>
      </>
    );
    if (round.length > 0) {
      return <RoundSummary round={round} results={results} left={left} actions={actions} />;
    }
    return (
      <div className="pt-6">
        <Notice
          kind="info"
          title={t('Você resolveu todos os seus erros', 'You’ve solved all your mistakes')}
          action={<div className="flex flex-wrap gap-2">{actions}</div>}
        >
          {t(
            'Refaça para fixar, ou analise outra partida para achar erros novos.',
            'Redo them to make them stick, or analyze another game to find new ones.',
          )}
        </Notice>
      </div>
    );
  }

  return (
    <ExerciseView
      key={exercise.id}
      exercise={exercise}
      username={username}
      depth={depth}
      focusTask={index > 0}
      timeline={<RoundTimeline round={round} index={index} results={results} />}
      notice={
        attempt.isError && (
          <Notice
            kind="error"
            title={t('Seu progresso não foi salvo', 'Your progress wasn’t saved')}
          >
            {t(
              'O navegador recusou a gravação. Dá para continuar, mas esta tentativa não conta.',
              'The browser refused to save it. You can keep going, but this try won’t count.',
            )}
          </Notice>
        )
      }
      onAttempt={(ok) => {
        attempt.mutate({ id: exercise.id, ok });
        setResults({ ...results, [exercise.id]: ok });
      }}
      onNext={() => setIndex(index + 1)}
    />
  );
}

function TrainingContent() {
  useLang();
  // gcTime 0: ao voltar para a tela, a rodada nasce de dados novos, e não do cache.
  const training = useQuery({
    queryKey: EXERCISES_KEY,
    queryFn: loadTraining,
    gcTime: 0,
    networkMode: 'always',
  });

  if (training.isError) {
    return (
      <div className="pt-6">
        <Notice
          kind="error"
          title={t('Não deu para abrir seus exercícios', 'Couldn’t open your exercises')}
          action={
            <Button variant="primary" onClick={() => void training.refetch()}>
              {t('Tentar de novo', 'Try again')}
            </Button>
          }
        >
          {t(
            'O navegador não deixou ler os dados salvos. Uma janela anônima pode causar isso.',
            'The browser blocked your saved data. A private window can cause this.',
          )}
        </Notice>
      </div>
    );
  }
  if (!training.data) return null; // leitura local: termina antes de um aviso fazer sentido

  const { username, depth, items } = training.data;
  if (username && items.length > 0) {
    return <Session items={items} username={username} depth={depth} />;
  }
  return (
    <div className="pt-6">
      <Notice
        kind="empty"
        title={t('Nenhum erro para treinar ainda', 'No mistakes to practice yet')}
        action={
          <Link to="/" viewTransition className={buttonClass('primary')}>
            {username
              ? t('Analisar uma partida', 'Analyze a game')
              : t('Ir para Partidas', 'Go to Games')}
          </Link>
        }
      >
        {username
          ? t(
              `Os erros de ${username} nas partidas analisadas viram exercícios aqui.`,
              `Mistakes ${username} makes in analyzed games turn into exercises here.`,
            )
          : t(
              'Diga seu usuário do chess.com em Partidas e analise um jogo. Seus erros viram exercícios aqui.',
              'Enter your chess.com username in Games and analyze one. Your mistakes turn into exercises here.',
            )}
      </Notice>
    </div>
  );
}

export function TrainingPage() {
  useLang();
  return (
    <>
      <title>{`${t('Treino', 'Practice')} | Blunder`}</title>
      <h1 className="sr-only">{t('Treine seus erros', 'Practice your mistakes')}</h1>
      <TrainingContent />
    </>
  );
}
