import { Mail } from 'lucide-react';
import { cn } from '../../../lib/cn';
import { TextField } from './TextField';

export function EmailField({
  readOnly = false,
  placeholder = 'you@example.com',
  leadingIcon,
  inputClassName,
  disabled,
  ...props
}) {
  const locked = Boolean(readOnly || disabled);
  return (
    <TextField
      {...props}
      type="email"
      autoComplete="email"
      placeholder={readOnly ? undefined : placeholder}
      leadingIcon={readOnly ? undefined : (leadingIcon ?? <Mail />)}
      inputClassName={readOnly ? cn('bg-transparent has-[:disabled]:bg-transparent', inputClassName) : inputClassName}
      disabled={locked}
      readOnly={readOnly}
    />
  );
}
