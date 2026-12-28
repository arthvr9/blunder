import type { ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ivory text-ebony hover:bg-ink',
  secondary: 'border border-edge text-ink hover:bg-raised',
  ghost: 'text-ink hover:bg-raised',
};

/** Classe de botão para usar em <Link>. */
export const buttonClass = (variant: Variant = 'secondary'): string =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]}`;

type ButtonProps = ComponentProps<'button'> & { variant?: Variant };

export function Button({ variant, className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`${buttonClass(variant)} ${className}`} {...props} />;
}
