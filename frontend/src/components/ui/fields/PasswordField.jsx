import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { TextField } from './TextField';

export function PasswordField({
  autoComplete = 'current-password',
  placeholder = 'Enter your password',
  disabled,
  size = 'lg',
  showLeadingIcon = true,
  ...props
}) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...props}
      size={size}
      type={visible ? 'text' : 'password'}
      autoComplete={autoComplete}
      placeholder={placeholder}
      disabled={disabled}
      leadingIcon={showLeadingIcon ? <Lock /> : undefined}
      trailingAddon={(
        <button
          type="button"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible((current) => !current)}
          disabled={disabled}
          className="inline-flex cursor-pointer rounded-sm text-fg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
        >
          {visible ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      )}
    />
  );
}
