import { TextField } from './TextField';

export function CurrencyField({ min = '0', inputMode = 'decimal', ...props }) {
  return (
    <TextField
      {...props}
      type="number"
      min={min}
      inputMode={inputMode}
      leadingText="$"
    />
  );
}
