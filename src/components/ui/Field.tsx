import { useId, type ComponentProps } from 'react';

type FieldProps = { label: string; hint?: string; error?: string | null } & (
  | ({ multiline?: false } & ComponentProps<'input'>)
  | ({ multiline: true } & ComponentProps<'textarea'>)
);

export const controlClass =
  'w-full min-h-11 rounded-md border border-edge bg-sunken px-3 py-2 text-ink placeholder:text-edge aria-invalid:border-blunder disabled:opacity-50';

export function Field({ label, hint, error, className = '', ...props }: FieldProps) {
  const id = useId();
  const shared = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? `${id}-note` : undefined,
  };
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {props.multiline ? <Textarea {...props} {...shared} /> : <Input {...props} {...shared} />}
      {(error || hint) && (
        <p
          id={`${id}-note`}
          role={error ? 'alert' : undefined}
          className={`text-sm ${error ? 'text-blunder' : 'text-muted'}`}
        >
          {error || hint}
        </p>
      )}
    </div>
  );
}

function Input({ multiline: _, ...props }: ComponentProps<'input'> & { multiline?: false }) {
  return <input className={controlClass} {...props} />;
}

function Textarea({ multiline: _, ...props }: ComponentProps<'textarea'> & { multiline: true }) {
  return <textarea rows={6} className={controlClass} {...props} />;
}
