import { t, useLang } from '@/i18n';

type AnalysisTimelineProps = { done: number; total: number };

/** Ocupa o lugar do gráfico enquanto a análise roda: a linha do tempo vai se enchendo. */
export function AnalysisTimeline({ done, total }: AnalysisTimelineProps) {
  useLang();
  const label =
    done === 0
      ? t('Na fila para analisar', 'Waiting to analyze')
      : t(`Analisando: ${done} de ${total} posições`, `Analyzing: ${done} of ${total} positions`);
  return (
    <div
      role="progressbar"
      aria-label={t('Análise da partida', 'Game analysis')}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="relative h-[calc(var(--chart-height,5.5rem)+1.375rem)] overflow-hidden rounded-sm bg-cloth"
    >
      <span
        className="absolute inset-0 origin-left bg-ivory transition-transform duration-300 ease-out"
        style={{ transform: `scaleX(${done / (total || 1)})` }}
      />
      <span className="sheet absolute top-1/2 left-3 -translate-y-1/2 px-2 py-1 text-sm font-semibold tabular-nums ring-1 ring-ebony">
        {label}
      </span>
    </div>
  );
}
