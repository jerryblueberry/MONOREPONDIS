import { Field } from '../field';
import { Input } from '../input/input';
import { cn } from '../../../lib/cn';

export function TextField({
  label,
  error,
  required,
  description,
  className,
  inputClassName,
  disabled,
  ...inputProps
}) {
  return (
    <Field
      className={className}
      label={label}
      description={description}
      error={error}
      required={required}
      disabled={disabled}
    >
      <Input {...inputProps} size="lg" className={cn(inputClassName)} disabled={disabled} />
    </Field>
  );
}
