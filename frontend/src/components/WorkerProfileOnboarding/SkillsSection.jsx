import React, { useState, useCallback, useMemo } from 'react';
import PropTypes from 'prop-types';
import { Plus, X } from 'lucide-react';
import { Button } from '../ui/button/button';
import { TextField } from '../ui/fields';
import useOnboardingStore from '../../stores/useOnboardingStore';
import { shallow } from 'zustand/shallow';

const DEFAULT_SKILLS = [
  'Personal Care',
  'Meal Preparation',
  'Working with Children',
  'Cleaning',
  'First Aid',
  'CPR',
];

const VALIDATION_RULES = {
  skillTags: {
    minCount: 0,
    maxCount: 10,
    required: false,
  },
};

/**
 * SkillsSection — add/remove skills with popular presets.
 * When skills already exist (e.g. from CV), chips lead so review is first.
 */
const SkillsSection = ({
  disabled = false,
  onValidationChange,
  showErrors = false,
}) => {
  const [newSkill, setNewSkill] = useState('');
  const [localErrors, setLocalErrors] = useState({});

  const skills = useOnboardingStore((state) => state.profile.skillTags || [], shallow);
  const updateProfile = useOnboardingStore((state) => state.updateProfile);

  const validateSkills = useCallback((skillList) => {
    const errors = [];

    if (!Array.isArray(skillList)) {
      errors.push('Skills must be an array');
    } else if (skillList.length < VALIDATION_RULES.skillTags.minCount) {
      errors.push(
        `Please add at least ${VALIDATION_RULES.skillTags.minCount} skill${VALIDATION_RULES.skillTags.minCount > 1 ? 's' : ''}`
      );
    } else if (skillList.length > VALIDATION_RULES.skillTags.maxCount) {
      errors.push(`Maximum ${VALIDATION_RULES.skillTags.maxCount} skills allowed`);
    }

    return errors;
  }, []);

  const notifyValidation = useCallback(
    (skillList) => {
      const errors = validateSkills(skillList);
      const errorMessage = errors.length > 0 ? errors[0] : null;

      if (onValidationChange) {
        onValidationChange({
          isValid: errors.length === 0,
          error: errorMessage,
          skills: skillList,
        });
      }
    },
    [validateSkills, onValidationChange]
  );

  const handleAddSkill = useCallback(() => {
    const trimmed = newSkill.trim();
    setLocalErrors({});

    if (!trimmed) {
      setLocalErrors({ newSkill: 'Skill name is required' });
      return;
    }
    if (trimmed.length < 2) {
      setLocalErrors({ newSkill: 'Skill name must be at least 2 characters' });
      return;
    }
    if (trimmed.length > 50) {
      setLocalErrors({ newSkill: 'Skill name must not exceed 50 characters' });
      return;
    }
    if (skills.includes(trimmed)) {
      setLocalErrors({ newSkill: 'This skill has already been added' });
      return;
    }
    if (skills.length >= VALIDATION_RULES.skillTags.maxCount) {
      setLocalErrors({
        newSkill: `Maximum ${VALIDATION_RULES.skillTags.maxCount} skills allowed`,
      });
      return;
    }

    const updatedSkills = [...skills, trimmed];
    updateProfile({ skillTags: updatedSkills });
    setNewSkill('');
    setLocalErrors({});
    notifyValidation(updatedSkills);
  }, [newSkill, skills, updateProfile, notifyValidation]);

  const handleRemoveSkill = useCallback(
    (skill) => {
      const updatedSkills = skills.filter((s) => s !== skill);
      updateProfile({ skillTags: updatedSkills });
      notifyValidation(updatedSkills);
    },
    [skills, updateProfile, notifyValidation]
  );

  const handleSuggestedSkillClick = useCallback(
    (skill) => {
      if (skills.includes(skill)) {
        handleRemoveSkill(skill);
      } else if (skills.length < VALIDATION_RULES.skillTags.maxCount) {
        const updatedSkills = [...skills, skill];
        updateProfile({ skillTags: updatedSkills });
        notifyValidation(updatedSkills);
      }
    },
    [skills, updateProfile, handleRemoveSkill, notifyValidation]
  );

  const handleNewSkillChange = useCallback(
    (e) => {
      setNewSkill(e.target.value);
      if (localErrors.newSkill) {
        setLocalErrors((prev) => ({ ...prev, newSkill: undefined }));
      }
    },
    [localErrors.newSkill]
  );

  React.useEffect(() => {
    notifyValidation(skills);
  }, [skills, notifyValidation]);

  const availablePresets = useMemo(
    () => DEFAULT_SKILLS.filter((skill) => !skills.includes(skill)),
    [skills]
  );

  const atMax = skills.length >= VALIDATION_RULES.skillTags.maxCount;
  const hasSkills = skills.length > 0;
  const sectionError = showErrors && localErrors.skillTags ? localErrors.skillTags : null;

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="skills-heading"
            className="text-body-md font-semibold text-fg-primary"
          >
            Skills & Expertise
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            {hasSkills
              ? 'Review the skills from your CV. Remove any that do not apply, or add more below.'
              : 'Add your specialized skills to showcase your expertise'}
          </p>
        </div>
        <p
          className={`shrink-0 pt-0.5 text-body-sm tabular-nums ${
            atMax ? 'font-medium text-fg-brand' : 'text-fg-secondary'
          }`}
        >
          {skills.length} of {VALIDATION_RULES.skillTags.maxCount}
        </p>
      </div>

      {hasSkills ? (
        <ul className="flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li key={skill}>
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-sm border border-border-default bg-bg-secondary py-1.5 pl-3 pr-1 text-body-sm font-medium text-fg-primary">
                <span className="min-w-0 truncate">{skill}</span>
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  disabled={disabled}
                  onClick={() => handleRemoveSkill(skill)}
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-tertiary hover:bg-bg-primary hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-sm text-fg-secondary">No skills added yet.</p>
      )}

      {atMax ? (
        <p className="text-body-sm text-fg-secondary" role="status">
          Maximum of {VALIDATION_RULES.skillTags.maxCount} skills. Remove one above to add a different skill.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <TextField
              className="min-w-0 flex-1"
              label="Add a skill"
              id="newSkill"
              placeholder="e.g. Personal Care"
              value={newSkill}
              onChange={handleNewSkillChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSkill();
                }
              }}
              error={localErrors.newSkill}
              maxLength={50}
              disabled={disabled}
            />
            <Button
              type="button"
              variant="secondary"
              size="lg"
              leadingIcon={<Plus />}
              onClick={handleAddSkill}
              disabled={disabled || !newSkill.trim()}
              className="w-full shrink-0 cursor-pointer sm:mt-[1.625rem] sm:w-auto"
            >
              Add
            </Button>
          </div>

          {!hasSkills && availablePresets.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-ui-sm font-medium text-fg-primary">Popular skills</p>
              <div className="flex flex-wrap gap-2">
                {availablePresets.map((skill) => (
                  <button
                    key={skill}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSuggestedSkillClick(skill)}
                    className="inline-flex cursor-pointer items-center rounded-sm border border-border-default bg-bg-primary px-3 py-1.5 text-body-sm font-medium text-fg-primary hover:border-border-brand hover:bg-bg-brand-subtle hover:text-fg-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:border-border-disabled disabled:bg-bg-disabled disabled:text-fg-disabled"
                  >
                    {skill}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      {sectionError ? (
        <p className="text-body-sm text-fg-error" role="alert">
          {sectionError}
        </p>
      ) : null}
    </div>
  );
};

SkillsSection.propTypes = {
  disabled: PropTypes.bool,
  onValidationChange: PropTypes.func,
  showErrors: PropTypes.bool,
};

export default SkillsSection;
