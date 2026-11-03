import { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { IconButton, InputAdornment, Popover, TextField } from '@mui/material';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import {
  DATE_PARTIAL_MESSAGE,
  DATE_PLACEHOLDER,
  formatJobDate,
  maskDateInput,
  parseJobDate,
} from './jobDate';

const fieldSx = (hasError) => ({
  width: '100%',
  '& .MuiOutlinedInput-root': {
    borderRadius: '12px',
    bgcolor: 'rgba(250, 250, 250, 0.6)',
    height: { xs: '48px', sm: '48px', md: '52px' },
    minHeight: { xs: '48px', sm: '48px', md: '52px' },
    alignItems: 'center',
    '& fieldset': {
      borderColor: hasError ? 'var(--color-border-error)' : 'var(--color-border-default)',
      borderWidth: '1px',
    },
    '&:hover fieldset': {
      borderColor: hasError ? 'var(--color-border-error)' : 'var(--color-border-strong)',
    },
    '&.Mui-focused': {
      bgcolor: 'background.paper',
      boxShadow: 'none',
      '& fieldset': {
        borderColor: hasError ? 'var(--color-border-error)' : 'var(--color-border-brand)',
        borderWidth: '1px',
      },
    },
  },
  '& .MuiInputLabel-root': {
    fontSize: { xs: '0.875rem', sm: '0.9375rem' },
    fontWeight: 500,
  },
  '& .MuiInputBase-input': {
    fontSize: { xs: '0.9375rem', sm: '1rem' },
    lineHeight: '24px',
    height: '24px',
    py: 0,
    px: { xs: 1, sm: 1.25 },
    fontWeight: 500,
  },
  '& .MuiFormHelperText-root': {
    m: { xs: 0.75, sm: 0.75 },
    mt: { xs: 0.5, sm: 0.75 },
    fontSize: { xs: '0.7rem', sm: '0.8125rem' },
    fontWeight: hasError ? 600 : 500,
    lineHeight: { xs: 1.4, sm: 1.5 },
  },
});

export default function JobDateField({
  id,
  name,
  label,
  value,
  onChange,
  disabled = false,
  required = false,
  errorMessage = '',
  helperText = '',
  minDate,
  maxDate,
  ariaLabel,
}) {
  const [text, setText] = useState(() => formatJobDate(value));
  const [localError, setLocalError] = useState('');
  const [anchor, setAnchor] = useState(null);
  const inputRef = useRef(null);
  const skipNullSync = useRef(false);
  const formatted = formatJobDate(value);

  useEffect(() => {
    if (!formatted) {
      if (skipNullSync.current) {
        skipNullSync.current = false;
        return;
      }
      setText('');
      setLocalError('');
      return;
    }
    setText(formatted);
    setLocalError('');
  }, [formatted]);

  const shownError = errorMessage || localError;
  const helper = shownError || helperText;

  const commit = (nextText, { blurred = false } = {}) => {
    setText(nextText);
    const digits = nextText.replace(/\D/g, '');
    if (!digits) {
      setLocalError('');
      onChange(null);
      return;
    }
    if (digits.length < 8) {
      setLocalError(blurred ? DATE_PARTIAL_MESSAGE : '');
      skipNullSync.current = true;
      onChange(null);
      return;
    }
    const parsed = parseJobDate(nextText);
    if (!parsed?.date || parsed.invalid) {
      setLocalError(parsed?.invalid || DATE_PARTIAL_MESSAGE);
      skipNullSync.current = true;
      onChange(null);
      return;
    }
    setLocalError('');
    onChange(parsed.date);
  };

  const handleChange = (event) => {
    const raw = event.target.value;
    const caret = event.target.selectionStart ?? raw.length;
    const next = maskDateInput(raw);
    const nextCaret = maskDateInput(raw.slice(0, caret)).length;
    commit(next);
    requestAnimationFrame(() => {
      const node = inputRef.current;
      if (!node || document.activeElement !== node) return;
      node.setSelectionRange(nextCaret, nextCaret);
    });
  };

  const pickDate = (date) => {
    if (!date) return;
    setAnchor(null);
    const next = formatJobDate(date);
    setText(next);
    setLocalError('');
    onChange(date);
  };

  return (
    <>
      <TextField
        fullWidth
        size="small"
        label={label}
        value={disabled ? '' : text}
        placeholder={DATE_PLACEHOLDER}
        disabled={disabled}
        required={required}
        error={Boolean(shownError)}
        helperText={disabled ? '' : helper}
        id={id}
        name={name}
        autoComplete="off"
        inputRef={inputRef}
        aria-label={ariaLabel}
        aria-required={required}
        aria-invalid={Boolean(shownError)}
        aria-describedby={shownError ? `${id}-helper-text` : undefined}
        onChange={handleChange}
        onBlur={() => commit(text, { blurred: true })}
        FormHelperTextProps={{ id: `${id}-helper-text` }}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <IconButton
                type="button"
                aria-label="Choose date"
                edge="end"
                disabled={disabled}
                onClick={(event) => setAnchor(event.currentTarget)}
                sx={{ width: 40, height: 40, cursor: 'pointer' }}
              >
                <Calendar size={18} aria-hidden="true" />
              </IconButton>
            </InputAdornment>
          ),
        }}
        sx={fieldSx(Boolean(shownError))}
      />
      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <DateCalendar
          value={value || null}
          onChange={pickDate}
          disableFuture
          minDate={minDate || undefined}
          maxDate={maxDate || undefined}
          reduceAnimations
        />
      </Popover>
    </>
  );
}
