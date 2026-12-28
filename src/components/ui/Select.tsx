import { useId, type ComponentProps } from 'react';

import { controlClass } from './Field';

type SelectProps = ComponentProps<'select'> & {
  label: string;
  options: { value: string; label: string }[];
};

export function Select({ label, options, className = '', ...props }: SelectProps) {
  const id = useId();
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <select id={id} className={controlClass} {...props}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
