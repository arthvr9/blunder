type ProgressProps = { label: string; done: number; total: number };

export function Progress({ label, done, total }: ProgressProps) {
  return (
    <label className="grid gap-1.5">
      <span className="flex justify-between gap-4">
        {label}
        <span className="text-muted tabular-nums">
          {done} de {total}
        </span>
      </span>
      <progress
        value={done}
        max={total || 1}
        className="h-2 w-full appearance-none overflow-hidden rounded-sm bg-sunken [&::-moz-progress-bar]:bg-ivory [&::-webkit-progress-bar]:bg-sunken [&::-webkit-progress-value]:bg-ivory [&::-webkit-progress-value]:transition-[width]"
      />
    </label>
  );
}
