import React, { useState, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Plus, X } from 'lucide-react';
import { Button } from '../ui/button/button';
import { TextField } from '../ui/fields';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../ui/select/select';
import { cn } from '../../lib/cn';
import useOnboardingStore from '../../stores/useOnboardingStore';
import { shallow } from 'zustand/shallow';

const DEFAULT_LANGUAGES = [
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
  'Bengali',
];

const PROFICIENCY_OPTIONS = [
  { value: 'basic', label: 'Basic' },
  { value: 'conversational', label: 'Conversational' },
  { value: 'fluent', label: 'Fluent' },
  { value: 'native', label: 'Native' },
];

const VALIDATION_RULES = {
  languages: {
    minCount: 1,
    maxCount: 7,
    required: true,
  },
};

/**
 * LanguageSection — languages with proficiency.
 * When languages already exist, list rows lead for easier review.
 */
const LanguageSection = ({
  disabled = false,
  onValidationChange,
  showErrors = false,
}) => {
  const [newLanguage, setNewLanguage] = useState('');
  const [languageProficiency, setLanguageProficiency] = useState('fluent');
  const [localErrors, setLocalErrors] = useState({});

  const languages = useOnboardingStore((state) => state.profile.languages || [], shallow);
  const addLanguage = useOnboardingStore((state) => state.addLanguage);
  const removeLanguage = useOnboardingStore((state) => state.removeLanguage);
  const updateLanguageProficiency = useOnboardingStore(
    (state) => state.updateLanguageProficiency
  );

  const getLanguageName = useCallback((lang) => {
    if (!lang) return null;
    if (typeof lang.language === 'string') {
      return lang.language;
    }
    return lang.language?.language || null;
  }, []);

  const validateLanguages = useCallback(
    (langs) => {
      const errors = [];

      if (!Array.isArray(langs) || langs.length < VALIDATION_RULES.languages.minCount) {
        errors.push(
          `Please add at least ${VALIDATION_RULES.languages.minCount} language${VALIDATION_RULES.languages.minCount > 1 ? 's' : ''}`
        );
      } else if (langs.length > VALIDATION_RULES.languages.maxCount) {
        errors.push(`Maximum ${VALIDATION_RULES.languages.maxCount} languages allowed`);
      } else {
        const invalidLanguages = langs.filter((lang) => {
          const languageName = getLanguageName(lang);
          return (
            !languageName ||
            !lang.proficiency ||
            !PROFICIENCY_OPTIONS.some((opt) => opt.value === lang.proficiency)
          );
        });

        if (invalidLanguages.length > 0) {
          errors.push('Please ensure all languages have valid names and proficiency levels');
        }

        const languageNames = langs.map(getLanguageName).filter(Boolean);
        const uniqueNames = [...new Set(languageNames)];
        if (languageNames.length !== uniqueNames.length) {
          errors.push('Duplicate languages are not allowed');
        }
      }

      return errors;
    },
    [getLanguageName]
  );

  const notifyValidation = useCallback(
    (langs) => {
      const errors = validateLanguages(langs);
      const errorMessage = errors.length > 0 ? errors[0] : null;

      if (onValidationChange) {
        onValidationChange({
          isValid: errors.length === 0,
          error: errorMessage,
          languages: langs,
        });
      }
    },
    [validateLanguages, onValidationChange]
  );

  const handleAddLanguage = useCallback(() => {
    const trimmed = newLanguage.trim();
    setLocalErrors({});

    if (!trimmed) {
      setLocalErrors({ newLanguage: 'Language name is required' });
      return;
    }
    if (trimmed.length < 2) {
      setLocalErrors({ newLanguage: 'Language name must be at least 2 characters' });
      return;
    }
    if (trimmed.length > 30) {
      setLocalErrors({ newLanguage: 'Language name must not exceed 30 characters' });
      return;
    }

    const languageExists = languages.some((lang) => getLanguageName(lang) === trimmed);
    if (languageExists) {
      setLocalErrors({ newLanguage: 'This language has already been added' });
      return;
    }
    if (languages.length >= VALIDATION_RULES.languages.maxCount) {
      setLocalErrors({
        newLanguage: `Maximum ${VALIDATION_RULES.languages.maxCount} languages allowed`,
      });
      return;
    }

    const newLangObj = {
      language: trimmed,
      proficiency: languageProficiency,
    };

    addLanguage(newLangObj);
    setNewLanguage('');
    setLanguageProficiency('fluent');
    setLocalErrors({});
    notifyValidation([...languages, newLangObj]);
  }, [
    newLanguage,
    languageProficiency,
    languages,
    addLanguage,
    getLanguageName,
    notifyValidation,
  ]);

  const handleRemoveLanguage = useCallback(
    (language) => {
      removeLanguage(language);
      const updatedLanguages = languages.filter((lang) => lang !== language);
      notifyValidation(updatedLanguages);
    },
    [languages, removeLanguage, notifyValidation]
  );

  const handleUpdateProficiency = useCallback(
    (languageName, proficiency) => {
      updateLanguageProficiency(languageName, proficiency);
      setTimeout(() => {
        notifyValidation(languages);
      }, 0);
    },
    [updateLanguageProficiency, languages, notifyValidation]
  );

  const handleSuggestedLanguageClick = useCallback(
    (language) => {
      const existingLang = languages.find(
        (lang) => getLanguageName(lang) === language
      );

      if (existingLang) {
        handleRemoveLanguage(existingLang);
      } else if (languages.length < VALIDATION_RULES.languages.maxCount) {
        const newLangObj = {
          language,
          proficiency: 'fluent',
        };
        addLanguage(newLangObj);
        notifyValidation([...languages, newLangObj]);
      }
    },
    [languages, addLanguage, getLanguageName, handleRemoveLanguage, notifyValidation]
  );

  const handleNewLanguageChange = useCallback(
    (e) => {
      setNewLanguage(e.target.value);
      if (localErrors.newLanguage) {
        setLocalErrors((prev) => ({ ...prev, newLanguage: undefined }));
      }
    },
    [localErrors.newLanguage]
  );

  React.useEffect(() => {
    notifyValidation(languages);
  }, [languages, notifyValidation]);

  const isLanguageSelected = useCallback(
    (language) =>
      languages.some((lang) => getLanguageName(lang) === language),
    [languages, getLanguageName]
  );

  const availablePresets = useMemo(
    () => DEFAULT_LANGUAGES.filter((language) => !isLanguageSelected(language)),
    [isLanguageSelected]
  );

  const atMax = languages.length >= VALIDATION_RULES.languages.maxCount;
  const hasLanguages = languages.length > 0;
  const sectionError =
    showErrors && localErrors.languages ? localErrors.languages : null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="languages-heading"
            className="text-body-md font-semibold text-fg-primary"
          >
            Languages Spoken
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            {hasLanguages
              ? 'Confirm each language and proficiency. Adjust or remove as needed.'
              : 'Select or add your communication languages'}
          </p>
        </div>
        <p
          className={`shrink-0 pt-0.5 text-body-sm tabular-nums ${
            atMax ? 'font-medium text-fg-brand' : 'text-fg-secondary'
          }`}
        >
          {languages.length} of {VALIDATION_RULES.languages.maxCount}
        </p>
      </div>

      {hasLanguages ? (
        <ul className="flex flex-col divide-y divide-border-default overflow-hidden rounded-md border border-border-default bg-bg-primary">
          {languages.map((lang, index) => {
            const languageName = getLanguageName(lang) || 'Unknown';
            const key = `${languageName}-${index}`;

            return (
              <li
                key={key}
                className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap sm:gap-3"
              >
                <p className="min-w-0 flex-1 truncate text-body-sm font-medium text-fg-primary">
                  {languageName}
                </p>
                <SelectV2
                  value={lang.proficiency || 'fluent'}
                  onValueChange={(next) =>
                    handleUpdateProficiency(languageName, next)
                  }
                  disabled={disabled}
                >
                  <SelectTriggerV2
                    size="md"
                    aria-label={`${languageName} proficiency`}
                    className={cn(
                      'h-10 w-full cursor-pointer bg-bg-secondary px-3 sm:w-40',
                      'focus-visible:border focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:shadow-none focus-visible:ring-0',
                    )}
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
                  aria-label={`Remove ${languageName}`}
                  disabled={disabled}
                  onClick={() => handleRemoveLanguage(lang)}
                  className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-tertiary hover:bg-bg-secondary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-body-sm text-fg-secondary">No languages added yet.</p>
      )}

      {atMax ? (
        <p className="text-body-sm text-fg-secondary" role="status">
          Maximum of {VALIDATION_RULES.languages.maxCount} languages. Remove one above to add another.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9.5rem_auto] sm:items-start">
            <TextField
              label="Language"
              id="newLanguage"
              placeholder="e.g. English"
              value={newLanguage}
              onChange={handleNewLanguageChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLanguage();
                }
              }}
              error={localErrors.newLanguage}
              maxLength={30}
              disabled={disabled}
            />
            <div className="min-w-0">
              <p className="text-ui-sm font-medium text-fg-primary">Level</p>
              <SelectV2
                value={languageProficiency}
                onValueChange={setLanguageProficiency}
                disabled={disabled}
              >
                <SelectTriggerV2
                  size="lg"
                  className="mt-1.5 w-full cursor-pointer bg-bg-secondary px-3 focus-visible:border focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:shadow-none focus-visible:ring-0"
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
              leadingIcon={<Plus />}
              onClick={handleAddLanguage}
              disabled={disabled || !newLanguage.trim()}
              className="w-full cursor-pointer sm:mt-[1.625rem] sm:w-auto"
            >
              Add
            </Button>
          </div>

          {!hasLanguages && availablePresets.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-ui-sm font-medium text-fg-primary">Popular languages</p>
              <div className="flex flex-wrap gap-2">
                {availablePresets.slice(0, 8).map((language) => (
                  <button
                    key={language}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSuggestedLanguageClick(language)}
                    className="inline-flex cursor-pointer items-center rounded-sm border border-border-default bg-bg-primary px-3 py-1.5 text-body-sm font-medium text-fg-primary hover:border-border-brand hover:bg-bg-brand-subtle hover:text-fg-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:border-border-disabled disabled:bg-bg-disabled disabled:text-fg-disabled"
                  >
                    {language}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      {sectionError ? (
        <div className="flex flex-col gap-0.5" role="alert">
          <p className="text-body-sm text-fg-error">{sectionError}</p>
          <p className="text-body-sm text-fg-secondary">
            Please add between {VALIDATION_RULES.languages.minCount} and{' '}
            {VALIDATION_RULES.languages.maxCount} languages.
          </p>
        </div>
      ) : null}
    </div>
  );
};

LanguageSection.propTypes = {
  disabled: PropTypes.bool,
  onValidationChange: PropTypes.func,
  showErrors: PropTypes.bool,
};

export default LanguageSection;
