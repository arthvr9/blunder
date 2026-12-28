import type { ReactNode } from 'react';

type NoticeProps = {
  kind: 'info' | 'empty' | 'error' | 'loading';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
};

const BAR: Record<NoticeProps['kind'], string> = {
  info: 'border-focus',
  empty: 'border-edge',
  error: 'border-blunder',
  loading: 'border-edge',
};

export function Notice({ kind, title, children, action }: NoticeProps) {
  return (
    <div
      role={kind === 'error' ? 'alert' : kind === 'empty' ? undefined : 'status'}
      className={`grid max-w-prose content-start justify-items-start gap-2 border-l-4 py-1 pl-4 ${BAR[kind]}`}
    >
      <p className="flex items-center gap-3 text-lg font-semibold">
        {kind === 'loading' && (
          <span
            aria-hidden
            className="size-4 shrink-0 animate-[spin_1.6s_steps(4)_infinite] rounded-sm bg-[conic-gradient(var(--color-ivory)_25%,var(--color-cloth)_0_50%,var(--color-ivory)_0_75%,var(--color-cloth)_0)]"
          />
        )}
        {title}
      </p>
      {children && <div className="text-muted">{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
