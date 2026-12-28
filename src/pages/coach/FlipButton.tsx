import { t, useLang } from '@/i18n';

export function FlipButton({ onClick }: { onClick: () => void }) {
  useLang();
  const label = t('Virar o tabuleiro', 'Flip the board');
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="-mr-1.5 grid h-8 w-9 shrink-0 place-items-center rounded-md text-muted -outline-offset-2 hover:text-ink"
    >
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
      >
        <path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4" />
      </svg>
    </button>
  );
}
