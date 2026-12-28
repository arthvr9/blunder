import { t, useLang } from '@/i18n';

type ProgressProps = { label: string; done: number; total: number };

export function Progress({ label, done, total }: ProgressProps) {
  useLang();
  return (
    <label className="grid gap-1.5">
      <span className="flex justify-between gap-4">
        {label}
        <span className="text-muted tabular-nums">
          {done} {t('de', 'of')} {total}
        </span>
      </span>
      <progress
        value={done}
        max={total || 1}
        className="h-2 w-full appearance-none overflow-hidden rounded-sm bg-cloth [&::-moz-progress-bar]:bg-ivory [&::-webkit-progress-bar]:bg-cloth [&::-webkit-progress-value]:bg-ivory"
      />
    </label>
  );
}
