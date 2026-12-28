import type { ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost';

/**
 * Hierarquia: `primary` é a próxima ação da tela, uma só. `secondary` é o resto que importa.
 * `ghost` é texto que age: serve ao que se usa de vez em quando.
 */
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-ink px-5 text-ground hover:not-disabled:bg-ink/85 disabled:bg-raised disabled:text-ink',
  secondary: 'bg-raised px-4 text-ink hover:not-disabled:bg-line',
  ghost: 'px-2 text-ink underline decoration-edge underline-offset-4 hover:not-disabled:decoration-ink',
};

/** Classe de botão para usar em <Link>. */
export const buttonClass = (variant: Variant = 'secondary'): string =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-md py-2 text-center leading-tight font-semibold transition-transform duration-100 active:not-disabled:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 ${VARIANTS[variant]}`;

type ButtonProps = ComponentProps<'button'> & { variant?: Variant };

export function Button({ variant, className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`${buttonClass(variant)} ${className}`} {...props} />;
}
