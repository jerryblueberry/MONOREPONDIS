import { forwardRef } from 'react';
import { Field } from '../field';
import { Input } from '../input/input';
import { cn } from '../../../lib/cn';

export const TextField = forwardRef(function TextField(
  {
    label,
    error,
    required,
    description,
    className,
    inputClassName,
    disabled,
    size = 'lg',
    ...inputProps
  },
  ref,
) {
  return (
    <Field
      className={className}
      label={label}
      description={description}
      error={error}
      required={required}
      disabled={disabled}
    >
      <Input
        ref={ref}
        {...inputProps}
        size={size}
        className={cn(inputClassName)}
        disabled={disabled}
        error={Boolean(error)}
      />
    </Field>
  );
});

TextField.displayName = 'TextField';
