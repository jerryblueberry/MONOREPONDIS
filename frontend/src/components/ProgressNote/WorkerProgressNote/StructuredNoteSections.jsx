import PropTypes from 'prop-types';
import { Plus, X } from 'lucide-react';
import { Button } from '../../ui/button/button';
import { Checkbox } from '../../ui/checkbox';
import { TextField } from '../../ui/fields';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../ui/select/select';

const SEVERITY_OPTIONS = ['low', 'medium', 'high', 'critical'];

const labelize = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

/**
 * Category-driven structured fields for progress notes.
 * Keeps incident / medical / goals / behavior data aligned with the backend schema.
 */
const StructuredNoteSections = ({
  category,
  structuredData,
  onChange,
  errors = {},
  disabled = false,
}) => {
  const data = structuredData || {};
  const incident = data.incident || {};
  const medical = data.medical || {};
  const vitals = medical.vitalSigns || {};
  const goals = Array.isArray(data.goals) ? data.goals : [];
  const behaviors = Array.isArray(data.behaviors) ? data.behaviors : [];

  const patch = (next) => onChange({ ...data, ...next });

  const patchIncident = (key, value) => {
    patch({ incident: { ...incident, [key]: value } });
  };

  const patchMedical = (key, value) => {
    patch({ medical: { ...medical, [key]: value } });
  };

  const patchVitals = (key, value) => {
    patchMedical('vitalSigns', { ...vitals, [key]: value });
  };

  if (category === 'incidents') {
    return (
      <section className="flex flex-col gap-4 rounded-sm border border-border-default bg-bg-secondary px-4 py-4">
        <div>
          <h3 className="text-body-md font-semibold text-fg-primary">Incident details</h3>
          <p className="mt-1 text-body-sm text-fg-secondary">
            Severity and follow-up are required before submit.
          </p>
        </div>
        <TextField
          label="Incident type"
          value={incident.incidentType || ''}
          onChange={(e) => patchIncident('incidentType', e.target.value)}
          disabled={disabled}
          placeholder="e.g. Fall, medication error, behavioural"
          inputClassName="bg-bg-primary focus-within:bg-bg-primary"
        />
        <div className="flex flex-col gap-2">
          <p className="text-body-sm font-medium text-fg-primary">
            Severity
            <span className="text-fg-error" aria-hidden="true"> *</span>
          </p>
          <SelectV2
            value={incident.severity || 'low'}
            onValueChange={(value) => patchIncident('severity', value)}
            disabled={disabled}
          >
            <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-primary hover:bg-bg-primary">
              <SelectValue placeholder="Select severity" />
            </SelectTriggerV2>
            <SelectContentV2>
              {SEVERITY_OPTIONS.map((option) => (
                <SelectItem key={option} value={option}>
                  {labelize(option)}
                </SelectItem>
              ))}
            </SelectContentV2>
          </SelectV2>
          {errors['structuredData.incident.severity'] ? (
            <p className="text-body-sm text-fg-error" role="alert">
              {errors['structuredData.incident.severity']}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="incident-follow-up"
            checked={incident.followUpRequired === true}
            disabled={disabled}
            onCheckedChange={(checked) => patchIncident('followUpRequired', checked === true)}
          />
          <label htmlFor="incident-follow-up" className="cursor-pointer text-body-sm text-fg-primary">
            Follow-up / escalation required
          </label>
        </div>
        <TextField
          label="Actions taken"
          value={(incident.actionsTaken || []).join(', ')}
          onChange={(e) =>
            patchIncident(
              'actionsTaken',
              e.target.value
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
            )
          }
          disabled={disabled}
          placeholder="Comma-separated actions"
          inputClassName="bg-bg-primary focus-within:bg-bg-primary"
        />
        <TextField
          label="Witnesses"
          value={(incident.witnesses || []).join(', ')}
          onChange={(e) =>
            patchIncident(
              'witnesses',
              e.target.value
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
            )
          }
          disabled={disabled}
          placeholder="Optional names"
          inputClassName="bg-bg-primary focus-within:bg-bg-primary"
        />
      </section>
    );
  }

  if (category === 'medical_notes' || category === 'medications') {
    return (
      <section className="flex flex-col gap-4 rounded-sm border border-border-default bg-bg-secondary px-4 py-4">
        <div>
          <h3 className="text-body-md font-semibold text-fg-primary">Medical details</h3>
          <p className="mt-1 text-body-sm text-fg-secondary">Optional vitals and observations.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Temperature"
            type="number"
            value={vitals.temperature ?? ''}
            onChange={(e) => patchVitals('temperature', e.target.value === '' ? '' : Number(e.target.value))}
            disabled={disabled}
            inputClassName="bg-bg-primary focus-within:bg-bg-primary"
          />
          <TextField
            label="Blood pressure"
            value={vitals.bloodPressure || ''}
            onChange={(e) => patchVitals('bloodPressure', e.target.value)}
            disabled={disabled}
            placeholder="e.g. 120/80"
            inputClassName="bg-bg-primary focus-within:bg-bg-primary"
          />
          <TextField
            label="Heart rate"
            type="number"
            value={vitals.heartRate ?? ''}
            onChange={(e) => patchVitals('heartRate', e.target.value === '' ? '' : Number(e.target.value))}
            disabled={disabled}
            inputClassName="bg-bg-primary focus-within:bg-bg-primary"
          />
          <TextField
            label="Respiratory rate"
            type="number"
            value={vitals.respiratoryRate ?? ''}
            onChange={(e) =>
              patchVitals('respiratoryRate', e.target.value === '' ? '' : Number(e.target.value))
            }
            disabled={disabled}
            inputClassName="bg-bg-primary focus-within:bg-bg-primary"
          />
        </div>
        <TextField
          label="Symptoms"
          value={(medical.symptoms || []).join(', ')}
          onChange={(e) =>
            patchMedical(
              'symptoms',
              e.target.value
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
            )
          }
          disabled={disabled}
          placeholder="Comma-separated"
          inputClassName="bg-bg-primary focus-within:bg-bg-primary"
        />
        <TextField
          label="Medications"
          value={(medical.medications || []).join(', ')}
          onChange={(e) =>
            patchMedical(
              'medications',
              e.target.value
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
            )
          }
          disabled={disabled}
          placeholder="Comma-separated"
          inputClassName="bg-bg-primary focus-within:bg-bg-primary"
        />
        <TextField
          label="Concerns"
          value={(medical.concerns || []).join(', ')}
          onChange={(e) =>
            patchMedical(
              'concerns',
              e.target.value
                .split(',')
                .map((part) => part.trim())
                .filter(Boolean),
            )
          }
          disabled={disabled}
          placeholder="Comma-separated"
          inputClassName="bg-bg-primary focus-within:bg-bg-primary"
        />
      </section>
    );
  }

  if (category === 'goals_progress') {
    return (
      <section className="flex flex-col gap-4 rounded-sm border border-border-default bg-bg-secondary px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-body-md font-semibold text-fg-primary">Goals progress</h3>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Add at least one goal note when using this category.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="cursor-pointer"
            disabled={disabled}
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={() =>
              patch({
                goals: [...goals, { notes: '', progress: 0 }],
              })
            }
          >
            Add goal
          </Button>
        </div>
        {goals.length === 0 ? (
          <p className="text-body-sm text-fg-secondary">No goals added yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {goals.map((goal, index) => (
              <li
                key={`goal-${index}`}
                className="rounded-sm border border-border-default bg-bg-primary px-3 py-3"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-body-sm font-medium text-fg-primary">Goal {index + 1}</p>
                  <button
                    type="button"
                    aria-label={`Remove goal ${index + 1}`}
                    className="inline-flex cursor-pointer text-fg-tertiary hover:text-fg-error"
                    disabled={disabled}
                    onClick={() =>
                      patch({ goals: goals.filter((_, i) => i !== index) })
                    }
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-col gap-3">
                  <TextField
                    label="Progress notes"
                    value={goal.notes || ''}
                    onChange={(e) => {
                      const next = [...goals];
                      next[index] = { ...goal, notes: e.target.value };
                      patch({ goals: next });
                    }}
                    disabled={disabled}
                    placeholder="What progress was observed?"
                    inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
                  />
                  <TextField
                    label="Progress %"
                    type="number"
                    min={0}
                    max={100}
                    value={goal.progress ?? 0}
                    onChange={(e) => {
                      const next = [...goals];
                      next[index] = {
                        ...goal,
                        progress: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      };
                      patch({ goals: next });
                    }}
                    disabled={disabled}
                    inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        {errors['structuredData.goals'] ? (
          <p className="text-body-sm text-fg-error" role="alert">
            {errors['structuredData.goals']}
          </p>
        ) : null}
      </section>
    );
  }

  if (category === 'behavioral_observations') {
    return (
      <section className="flex flex-col gap-4 rounded-sm border border-border-default bg-bg-secondary px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-body-md font-semibold text-fg-primary">Behaviours</h3>
            <p className="mt-1 text-body-sm text-fg-secondary">Optional structured observations.</p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="cursor-pointer"
            disabled={disabled}
            leadingIcon={<Plus aria-hidden="true" />}
            onClick={() =>
              patch({
                behaviors: [
                  ...behaviors,
                  { behavior: '', frequency: '', triggers: [], interventions: [] },
                ],
              })
            }
          >
            Add behaviour
          </Button>
        </div>
        {behaviors.length === 0 ? (
          <p className="text-body-sm text-fg-secondary">No behaviours recorded.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {behaviors.map((item, index) => (
              <li
                key={`behavior-${index}`}
                className="rounded-sm border border-border-default bg-bg-primary px-3 py-3"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <p className="text-body-sm font-medium text-fg-primary">Behaviour {index + 1}</p>
                  <button
                    type="button"
                    aria-label={`Remove behaviour ${index + 1}`}
                    className="inline-flex cursor-pointer text-fg-tertiary hover:text-fg-error"
                    disabled={disabled}
                    onClick={() =>
                      patch({ behaviors: behaviors.filter((_, i) => i !== index) })
                    }
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex flex-col gap-3">
                  <TextField
                    label="Behaviour"
                    value={item.behavior || ''}
                    onChange={(e) => {
                      const next = [...behaviors];
                      next[index] = { ...item, behavior: e.target.value };
                      patch({ behaviors: next });
                    }}
                    disabled={disabled}
                    inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
                  />
                  <TextField
                    label="Frequency"
                    value={item.frequency || ''}
                    onChange={(e) => {
                      const next = [...behaviors];
                      next[index] = { ...item, frequency: e.target.value };
                      patch({ behaviors: next });
                    }}
                    disabled={disabled}
                    placeholder="e.g. Twice during shift"
                    inputClassName="bg-bg-secondary focus-within:bg-bg-primary"
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return null;
};

StructuredNoteSections.propTypes = {
  category: PropTypes.string.isRequired,
  structuredData: PropTypes.object,
  onChange: PropTypes.func.isRequired,
  errors: PropTypes.object,
  disabled: PropTypes.bool,
};

export default StructuredNoteSections;
