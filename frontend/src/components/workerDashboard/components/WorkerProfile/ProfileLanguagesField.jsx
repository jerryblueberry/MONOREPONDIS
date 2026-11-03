import { useCallback, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { X } from 'lucide-react';
import { Button } from '../../../ui/button/button';
import { TextField } from '../../../ui/fields';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../../ui/select/select';

const MAX_LANGUAGES = 7;
const MIN_LANGUAGES = 1;

const PROFICIENCY_OPTIONS = [
  { value: 'basic', label: 'Basic' },
  { value: 'conversational', label: 'Conversational' },
  { value: 'fluent', label: 'Fluent' },
  { value: 'native', label: 'Native' },
];

const SUGGESTIONS = [
  'English',
  'Mandarin',
  'Cantonese',
  'Arabic',
  'Vietnamese',
  'Italian',
  'Greek',
  'Hindi',
  'Spanish',
  'French',
];

export const normalizeLanguages = (raw = []) => (
  (Array.isArray(raw) ? raw : [])
    .map((item) => {
      const language = typeof item?.language === 'string'
        ? item.language.trim()
        : String(item?.language?.language || '').trim();
      const proficiency = String(item?.proficiency || 'fluent').toLowerCase();
      if (!language) return null;
      if (!PROFICIENCY_OPTIONS.some((opt) => opt.value === proficiency)) return null;
      return { language, proficiency };
    })
    .filter(Boolean)
);

export const languagesEqual = (a = [], b = []) => {
  if (a.length !== b.length) return false;
  return a.every((item, index) => (
    item.language === b[index]?.language && item.proficiency === b[index]?.proficiency
  ));
};

const ProfileLanguagesField = ({
  value = [],
  onChange,
  disabled = false,
  error = '',
  headingId,
}) => {
  const [name, setName] = useState('');
  const [proficiency, setProficiency] = useState('fluent');
  const [localError, setLocalError] = useState('');

  const languages = useMemo(() => normalizeLanguages(value), [value]);

  const availableSuggestions = useMemo(
    () => SUGGESTIONS.filter(
      (suggestion) => !languages.some((item) => item.language.toLowerCase() === suggestion.toLowerCase()),
    ),
    [languages],
  );

  const emit = useCallback((next) => {
    onChange?.(normalizeLanguages(next));
  }, [onChange]);

  const addLanguage = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) {
      setLocalError('Enter a language name');
      return;
    }
    if (languages.length >= MAX_LANGUAGES) {
      setLocalError(`You can add up to ${MAX_LANGUAGES} languages`);
      return;
    }
    if (languages.some((item) => item.language.toLowerCase() === trimmed.toLowerCase())) {
      setLocalError('This language is already listed');
      return;
    }
    emit([...languages, { language: trimmed, proficiency }]);
    setName('');
    setProficiency('fluent');
    setLocalError('');
  }, [name, proficiency, languages, emit]);

  const removeLanguage = useCallback((languageName) => {
    if (languages.length <= MIN_LANGUAGES) {
      setLocalError('Keep at least one language');
      return;
    }
    emit(languages.filter((item) => item.language !== languageName));
    setLocalError('');
  }, [languages, emit]);

  const updateProficiency = useCallback((languageName, nextProficiency) => {
    emit(languages.map((item) => (
      item.language === languageName
        ? { ...item, proficiency: nextProficiency }
        : item
    )));
  }, [languages, emit]);

  const addFieldError = localError && localError !== 'Keep at least one language'
    ? localError
    : undefined;
  const sectionError = error || (localError === 'Keep at least one language' ? localError : '');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-body-md font-medium text-fg-primary">
            Languages
            <span className="text-fg-error" aria-hidden="true"> *</span>
          </h2>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Languages you can use with clients. At least one is required.
          </p>
        </div>
        <p className="shrink-0 pt-0.5 text-body-sm tabular-nums text-fg-secondary">
          {languages.length} of {MAX_LANGUAGES}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9.5rem_auto] sm:items-start">
        <TextField
          label="Language"
          value={name}
          error={addFieldError}
          disabled={disabled || languages.length >= MAX_LANGUAGES}
          placeholder="e.g. English"
          maxLength={30}
          onChange={(event) => {
            setName(event.target.value);
            if (localError) setLocalError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addLanguage();
            }
          }}
        />
        <div className="min-w-0">
          <p className="text-body-sm font-medium text-fg-primary">Level</p>
          <SelectV2 value={proficiency} onValueChange={setProficiency} disabled={disabled}>
            <SelectTriggerV2
              size="lg"
              className="mt-1.5 w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary"
            >
              <SelectValue placeholder="Level" />
            </SelectTriggerV2>
            <SelectContentV2>
              {PROFICIENCY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContentV2>
          </SelectV2>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={addLanguage}
          disabled={disabled || !name.trim() || languages.length >= MAX_LANGUAGES}
          className="w-full cursor-pointer sm:mt-[1.625rem] sm:w-auto"
        >
          Add
        </Button>
      </div>

      {availableSuggestions.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {availableSuggestions.slice(0, 6).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={disabled || languages.length >= MAX_LANGUAGES}
              onClick={() => {
                setName(suggestion);
                setLocalError('');
              }}
              className="cursor-pointer rounded-sm border border-border-default bg-bg-secondary px-2.5 py-1 text-body-sm text-fg-secondary hover:border-border-strong hover:bg-bg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}

      {languages.length > 0 ? (
        <ul className="grid gap-2">
          {languages.map((item) => (
            <li
              key={item.language}
              className="flex items-center gap-3 rounded-sm border border-border-default bg-bg-secondary px-3 py-2"
            >
              <p className="min-w-0 flex-1 text-body-md font-medium text-fg-primary">
                {item.language}
              </p>
              <SelectV2
                value={item.proficiency}
                onValueChange={(next) => updateProficiency(item.language, next)}
                disabled={disabled}
              >
                <SelectTriggerV2
                  size="md"
                  aria-label={`${item.language} proficiency`}
                  className="w-[9.5rem] shrink-0 cursor-pointer bg-bg-primary hover:bg-bg-primary"
                >
                  <SelectValue />
                </SelectTriggerV2>
                <SelectContentV2>
                  {PROFICIENCY_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContentV2>
              </SelectV2>
              <button
                type="button"
                aria-label={`Remove ${item.language}`}
                disabled={disabled || languages.length <= MIN_LANGUAGES}
                onClick={() => removeLanguage(item.language)}
                className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-primary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-sm text-fg-secondary">No languages added yet.</p>
      )}

      {sectionError ? (
        <p className="text-body-sm text-fg-error" role="alert">{sectionError}</p>
      ) : null}
    </div>
  );
};

ProfileLanguagesField.propTypes = {
  value: PropTypes.arrayOf(PropTypes.shape({
    language: PropTypes.string,
    proficiency: PropTypes.string,
  })),
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  error: PropTypes.string,
  headingId: PropTypes.string,
};

export { MAX_LANGUAGES, MIN_LANGUAGES, PROFICIENCY_OPTIONS };
export default ProfileLanguagesField;
