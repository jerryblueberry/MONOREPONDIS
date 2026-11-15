import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Helmet } from 'react-helmet';
import { toast } from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  FileCheck2,
  HeartPulse,
  Plus,
  Shield,
  ShieldPlus,
  Syringe,
  Thermometer,
  Trash2,
} from 'lucide-react';
import useOnboardingStore, { useHealthInfoMutation } from '../../stores/useOnboardingStore';
import { stableSerialize } from '../../utils/onboardingDirty';
import { Badge } from '../ui/badge/badge';
import { Button } from '../ui/button/button';
import { Checkbox } from '../ui/checkbox/checkbox';
import { DateField } from '../ui/fields/DateField';
import { Input } from '../ui/input/input';
import { StatusBanner } from '../ClientComponents/ClientSettings/SettingsPrimitives';

const fieldClassName = 'mt-1.5 w-full bg-bg-secondary focus-within:bg-bg-primary';

const textareaClassName = (hasError) =>
  [
    'mt-1.5 min-h-24 w-full resize-y rounded-sm border px-3 py-2 text-body-sm text-fg-primary transition-colors',
    'bg-bg-secondary hover:border-border-strong',
    'focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none focus-visible:shadow-none',
    'placeholder:text-fg-tertiary',
    hasError ? 'border-border-error' : 'border-border-default',
  ].join(' ');

const toIsoDate = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const fromIsoDate = (value) => {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

function Section({ id, icon: Icon, title, description, children, className = '' }) {
  return (
    <section
      className={['flex h-full flex-col rounded-md border border-border-default bg-bg-primary', className]
        .filter(Boolean)
        .join(' ')}
      aria-labelledby={id}
    >
      <div className="flex items-start gap-3 border-b border-border-default px-4 py-3 sm:px-5">
        <span
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-bg-brand-subtle text-fg-brand"
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-body-md font-semibold text-fg-primary">
            {title}
          </h2>
          {description ? (
            <p className="mt-1 text-body-sm text-fg-secondary">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-4 px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

Section.propTypes = {
  id: PropTypes.string.isRequired,
  icon: PropTypes.elementType.isRequired,
  title: PropTypes.string.isRequired,
  description: PropTypes.string,
  children: PropTypes.node,
  className: PropTypes.string,
};

function YesNoControl({
  name,
  label,
  required = false,
  value,
  onChange,
  error,
  yesLabel = 'Yes',
  noLabel = 'No',
  hint,
  className = '',
}) {
  const labelId = useId();
  return (
    <fieldset className={['min-w-0', className].filter(Boolean).join(' ')}>
      <legend id={labelId} className="text-body-sm font-medium text-fg-primary">
        {label}
        {required ? <span className="text-fg-error" aria-hidden="true"> *</span> : null}
      </legend>
      {hint ? <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">{hint}</p> : null}
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-required={required || undefined}
        aria-invalid={Boolean(error) || undefined}
        className="mt-3 grid grid-cols-2 gap-2"
      >
        {[
          { optionValue: true, optionLabel: yesLabel },
          { optionValue: false, optionLabel: noLabel },
        ].map(({ optionValue, optionLabel }) => {
          const selected = value === optionValue;
          return (
            <button
              key={String(optionValue)}
              type="button"
              role="radio"
              name={name}
              aria-checked={selected}
              onClick={() => onChange(name, optionValue)}
              className={[
                'inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-sm border px-3 py-2.5 text-body-sm font-medium transition-colors',
                'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
                selected
                  ? 'border-border-brand bg-bg-brand-subtle text-fg-brand'
                  : 'border-border-strong bg-bg-primary text-fg-primary hover:border-border-brand hover:bg-bg-brand-subtle hover:text-fg-brand',
              ].join(' ')}
            >
              {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
              <span>{optionLabel}</span>
            </button>
          );
        })}
      </div>
      {error ? (
        <p className="mt-1.5 text-body-sm text-fg-error" role="alert">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

YesNoControl.propTypes = {
  name: PropTypes.string.isRequired,
  label: PropTypes.string.isRequired,
  required: PropTypes.bool,
  value: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  yesLabel: PropTypes.string,
  noLabel: PropTypes.string,
  hint: PropTypes.string,
  className: PropTypes.string,
};

function VaccineStatusCard({
  icon: Icon,
  title,
  hint,
  name,
  value,
  onChange,
  error,
}) {
  return (
    <div className="flex flex-col gap-4 rounded-md border border-border-default bg-bg-primary p-4">
      <div className="flex items-start gap-3">
        <span
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-bg-secondary text-fg-brand"
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-body-md font-semibold text-fg-primary">{title}</p>
          <p className="mt-1 text-body-sm text-fg-secondary">{hint}</p>
        </div>
      </div>
      <YesNoControl
        name={name}
        label={`Have you received a ${title} vaccine?`}
        required
        value={value}
        onChange={onChange}
        error={error}
        yesLabel="Vaccinated"
        noLabel="Not vaccinated"
      />
    </div>
  );
}

VaccineStatusCard.propTypes = {
  icon: PropTypes.elementType.isRequired,
  title: PropTypes.string.isRequired,
  hint: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  value: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
};

const HealthInformation = ({ onComplete, onError }) => {
  const healthInformation = useOnboardingStore((state) => state.healthInformation);
  const updateHealthInformation = useOnboardingStore((state) => state.updateHealthInformation);
  const addVaccination = useOnboardingStore((state) => state.addVaccination);
  const removeVaccination = useOnboardingStore((state) => state.removeVaccination);
  const prevStep = useOnboardingStore((state) => state.prevStep);
  const isLoading = useOnboardingStore((state) => state.isLoading);
  const healthStepComplete = useOnboardingStore(
    (state) => state.profileCompleteness?.completedSections?.healthInformation
  );
  const baselineRef = useRef(null);
  const hasHydratedRef = useRef(false);

  const [newVaccine, setNewVaccine] = useState({
    name: '',
    vaccinated: false,
    date: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const { mutate: saveHealthInfo, isPending: isSaving } = useHealthInfoMutation();

  const medicalDescId = useId();
  const workersDetailsId = useId();
  const accommodationId = useId();
  const clearanceNotesId = useId();
  const vaccineNameId = useId();

  // Stable compare/save shape — no full object spread, matches mutation sanitization.
  const buildHealthPayload = useCallback((source) => {
    const otherVaccinations = (source?.otherVaccinations || [])
      .map((vax) => ({
        name: (vax.name || '').trim(),
        vaccinated: Boolean(vax.vaccinated),
        date: vax.vaccinated && vax.date ? vax.date : null,
      }))
      .filter((vax) => vax.name)
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      hasWorkersCompensation: source?.hasWorkersCompensation ?? null,
      workersCompensationDetails: source?.hasWorkersCompensation
        ? ((source?.workersCompensationDetails || '').trim() || null)
        : null,
      hasMedicalConditions: source?.hasMedicalConditions ?? null,
      medicalConditionsDescription: source?.hasMedicalConditions
        ? ((source?.medicalConditionsDescription || '').trim() || null)
        : null,
      conditionsAffectingWork: source?.requiresSpecialAccommodation
        ? ((source?.conditionsAffectingWork || '').trim() || null)
        : null,
      covidVaccinated: source?.covidVaccinated ?? null,
      fluVaccinated: source?.fluVaccinated ?? null,
      otherVaccinations,
      hasHealthClearance: source?.hasHealthClearance ?? null,
      healthClearanceDate: source?.hasHealthClearance
        ? (source?.healthClearanceDate || null)
        : null,
      clearanceNotes: (
        source?.clearanceNotes || source?.healthClearanceNotes || ''
      ).trim() || null,
      canLiftPatients: source?.canLiftPatients ?? null,
      requiresSpecialAccommodation: source?.requiresSpecialAccommodation ?? null,
    };
  }, []);

  useEffect(() => {
    if (!healthInformation) {
      if (hasHydratedRef.current) return;
      updateHealthInformation({
        hasWorkersCompensation: null,
        workersCompensationDetails: '',
        hasMedicalConditions: null,
        medicalConditionsDescription: '',
        conditionsAffectingWork: '',
        covidVaccinated: null,
        fluVaccinated: null,
        otherVaccinations: [],
        hasHealthClearance: null,
        healthClearanceDate: null,
        clearanceNotes: '',
        canLiftPatients: null,
        requiresSpecialAccommodation: null,
      });
      return;
    }

    if (hasHydratedRef.current) return;
    hasHydratedRef.current = true;
    baselineRef.current = stableSerialize(buildHealthPayload(healthInformation));
  }, [healthInformation, updateHealthInformation, buildHealthPayload]);

  const setBooleanField = useCallback((name, value) => {
    const patch = { [name]: value };
    if (name === 'hasHealthClearance' && value !== true) {
      patch.healthClearanceDate = null;
    }
    if (name === 'hasMedicalConditions' && value !== true) {
      patch.medicalConditionsDescription = '';
    }
    if (name === 'hasWorkersCompensation' && value !== true) {
      patch.workersCompensationDetails = '';
    }
    if (name === 'requiresSpecialAccommodation' && value !== true) {
      patch.conditionsAffectingWork = '';
    }
    updateHealthInformation(patch);
    setFormErrors((prev) => {
      const next = { ...prev, [name]: null };
      if (name === 'hasHealthClearance') next.healthClearanceDate = null;
      if (name === 'hasMedicalConditions') next.medicalConditionsDescription = null;
      if (name === 'hasWorkersCompensation') next.workersCompensationDetails = null;
      if (name === 'requiresSpecialAccommodation') next.conditionsAffectingWork = null;
      return next;
    });
  }, [updateHealthInformation]);

  const setTextField = useCallback((name, value) => {
    updateHealthInformation({ [name]: value });
    setFormErrors((prev) => (prev[name] ? { ...prev, [name]: null } : prev));
  }, [updateHealthInformation]);

  const handleAddVaccine = useCallback(() => {
    const trimmedName = newVaccine.name.trim();
    if (!trimmedName) {
      toast.error('Please enter a vaccine name');
      return;
    }

    const isDuplicate = healthInformation.otherVaccinations?.some(
      (vax) => vax.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (isDuplicate) {
      toast.error('This vaccination has already been added');
      return;
    }

    addVaccination({
      name: trimmedName,
      vaccinated: newVaccine.vaccinated,
      ...(newVaccine.vaccinated && newVaccine.date ? { date: newVaccine.date } : {}),
    });
    setNewVaccine({ name: '', vaccinated: false, date: '' });
    toast.success('Vaccination added');
  }, [newVaccine, healthInformation?.otherVaccinations, addVaccination]);

  const handleRemoveVaccination = useCallback((index, vaccineName) => {
    removeVaccination(index);
    toast.success(`${vaccineName} removed`);
  }, [removeVaccination]);

  const validateForm = useCallback(() => {
    const errors = {};
    const healthInfo = healthInformation;
    const requiredBooleanFields = [
      'hasWorkersCompensation',
      'hasMedicalConditions',
      'covidVaccinated',
      'fluVaccinated',
      'hasHealthClearance',
      'canLiftPatients',
      'requiresSpecialAccommodation',
    ];

    requiredBooleanFields.forEach((field) => {
      if (healthInfo[field] === null || healthInfo[field] === undefined) {
        errors[field] = 'This field is required';
      }
    });

    if (
      healthInfo.hasMedicalConditions === true
      && !healthInfo.medicalConditionsDescription?.trim()
    ) {
      errors.medicalConditionsDescription = 'Please describe your medical conditions';
    }

    if (
      healthInfo.hasWorkersCompensation === true
      && !healthInfo.workersCompensationDetails?.trim()
    ) {
      errors.workersCompensationDetails = 'Please provide workers compensation details';
    }

    if (
      healthInfo.requiresSpecialAccommodation === true
      && !healthInfo.conditionsAffectingWork?.trim()
    ) {
      errors.conditionsAffectingWork = 'Please describe the accommodations needed';
    }

    if (healthInfo.hasHealthClearance === true && !fromIsoDate(healthInfo.healthClearanceDate)) {
      errors.healthClearanceDate = 'Please provide the clearance date';
    }

    return errors;
  }, [healthInformation]);

  const handleSubmit = useCallback((event) => {
    event.preventDefault();
    const errors = validateForm();
    setFormErrors(errors);

    if (Object.keys(errors).length > 0) {
      const firstErrorField = Object.keys(errors)[0];
      const element =
        document.querySelector(`[name="${firstErrorField}"]`)
        || document.getElementById(firstErrorField);
      element?.focus?.();
      element?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      toast.error('Please fix the errors before submitting');
      return;
    }

    const dataToSend = buildHealthPayload(healthInformation);
    const unchanged = Boolean(
      baselineRef.current
      && stableSerialize(dataToSend) === baselineRef.current
    );

    // Completed step with no edits — finish without a redundant health POST.
    if (healthStepComplete && unchanged) {
      onComplete?.({ skipped: true });
      return;
    }

    saveHealthInfo(dataToSend, {
      onSuccess: () => {
        baselineRef.current = stableSerialize(dataToSend);
        hasHydratedRef.current = true;
        toast.success('Health information saved successfully');
        onComplete?.({ skipped: false });
      },
      onError: (error) => {
        toast.error(error.message || 'Failed to save health information');
        onError?.(error.message);
      },
    });
  }, [
    validateForm,
    healthInformation,
    saveHealthInfo,
    onComplete,
    onError,
    buildHealthPayload,
    healthStepComplete,
  ]);

  if (!healthInformation) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-10">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-border-brand border-t-transparent"
          aria-hidden="true"
        />
        <p className="text-body-sm text-fg-secondary">Loading health information…</p>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Health Information - Support Worker Onboarding | Aecus Care</title>
        <meta
          name="description"
          content="Complete your health information for support worker onboarding."
        />
      </Helmet>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="flex w-full min-h-0 flex-1 flex-col gap-4"
      >
        <StatusBanner variant="info" title="Safety and capacity">
          Answer honestly — lifting ability and vaccination status help match suitable jobs.
          Free-text medical notes stay private from clients.
        </StatusBanner>

        <div className="grid items-start gap-4 md:grid-cols-2">
          <Section
            id="medical-conditions"
            icon={HeartPulse}
            title="Medical conditions"
            description="Any condition that may affect support work duties."
          >
            <YesNoControl
              name="hasMedicalConditions"
              label="Do you have health conditions that may affect safe support work?"
              required
              value={healthInformation.hasMedicalConditions}
              onChange={setBooleanField}
              error={formErrors.hasMedicalConditions}
            />

            {healthInformation.hasMedicalConditions === true ? (
              <div className="min-w-0">
                <label htmlFor={medicalDescId} className="text-body-sm font-medium text-fg-primary">
                  Describe your health conditions
                  <span className="text-fg-error" aria-hidden="true"> *</span>
                </label>
                <textarea
                  id={medicalDescId}
                  name="medicalConditionsDescription"
                  rows={3}
                  value={healthInformation.medicalConditionsDescription || ''}
                  onChange={(event) => setTextField('medicalConditionsDescription', event.target.value)}
                  placeholder="Conditions, medications, or concerns that may affect your work"
                  aria-invalid={Boolean(formErrors.medicalConditionsDescription) || undefined}
                  className={textareaClassName(Boolean(formErrors.medicalConditionsDescription))}
                />
                {formErrors.medicalConditionsDescription ? (
                  <p className="mt-1.5 text-body-sm text-fg-error" role="alert">
                    {formErrors.medicalConditionsDescription}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Section>

          <Section
            id="workers-compensation"
            icon={Briefcase}
            title="Workers compensation"
            description="Confirm your workers’ compensation cover."
          >
            <YesNoControl
              name="hasWorkersCompensation"
              label="Are you covered by workers’ compensation insurance?"
              required
              value={healthInformation.hasWorkersCompensation}
              onChange={setBooleanField}
              error={formErrors.hasWorkersCompensation}
            />

            {healthInformation.hasWorkersCompensation === true ? (
              <div className="min-w-0">
                <label htmlFor={workersDetailsId} className="text-body-sm font-medium text-fg-primary">
                  Coverage details
                  <span className="text-fg-error" aria-hidden="true"> *</span>
                </label>
                <Input
                  id={workersDetailsId}
                  name="workersCompensationDetails"
                  size="lg"
                  value={healthInformation.workersCompensationDetails || ''}
                  onChange={(event) => setTextField('workersCompensationDetails', event.target.value)}
                  placeholder="Insurer, claim number, or coverage notes"
                  error={Boolean(formErrors.workersCompensationDetails)}
                  className={fieldClassName}
                />
                {formErrors.workersCompensationDetails ? (
                  <p className="mt-1.5 text-body-sm text-fg-error" role="alert">
                    {formErrors.workersCompensationDetails}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Section>
        </div>

        <Section
          id="vaccinations"
          icon={Syringe}
          title="Vaccinations"
          description="COVID-19, flu, and any other vaccines relevant to client care."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <VaccineStatusCard
              icon={ShieldPlus}
              title="COVID-19"
              hint="Often required for NDIS and aged-care placements."
              name="covidVaccinated"
              value={healthInformation.covidVaccinated}
              onChange={setBooleanField}
              error={formErrors.covidVaccinated}
            />
            <VaccineStatusCard
              icon={Thermometer}
              title="Seasonal flu"
              hint="Reduces risk when supporting vulnerable clients."
              name="fluVaccinated"
              value={healthInformation.fluVaccinated}
              onChange={setBooleanField}
              error={formErrors.fluVaccinated}
            />
          </div>

          <div className="rounded-md border border-border-default bg-bg-primary p-4">
            <div className="flex items-start gap-3">
              <span
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-bg-secondary text-fg-brand"
                aria-hidden="true"
              >
                <Syringe className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-body-sm font-medium text-fg-primary">Other vaccines</p>
                <p className="mt-0.5 text-body-sm text-fg-secondary">
                  Optional. Hepatitis B, tetanus, or similar.
                </p>
              </div>
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] md:items-end">
              <div className="min-w-0">
                <label htmlFor={vaccineNameId} className="text-body-sm font-medium text-fg-primary">
                  Vaccine name
                </label>
                <Input
                  id={vaccineNameId}
                  name="name"
                  size="lg"
                  value={newVaccine.name}
                  onChange={(event) => setNewVaccine((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="e.g. Hepatitis B"
                  className={fieldClassName}
                />
              </div>

              <div className="min-w-0">
                <p className="text-body-sm font-medium text-fg-primary">Date</p>
                <DateField
                  value={fromIsoDate(newVaccine.date)}
                  onChange={(date) => setNewVaccine((prev) => ({ ...prev, date: toIsoDate(date) }))}
                  disableFuture
                  disabled={!newVaccine.vaccinated}
                  className="mt-1.5"
                />
              </div>

              <Button
                type="button"
                variant="secondary"
                size="lg"
                className="w-full cursor-pointer md:w-auto"
                leadingIcon={<Plus aria-hidden="true" />}
                disabled={!newVaccine.name.trim()}
                onClick={handleAddVaccine}
              >
                Add
              </Button>
            </div>

            <div className="mt-3 flex min-h-11 items-center rounded-md border border-border-default bg-bg-primary px-3">
              <Checkbox
                checked={newVaccine.vaccinated}
                onCheckedChange={(checked) => {
                  setNewVaccine((prev) => ({
                    ...prev,
                    vaccinated: Boolean(checked),
                    date: checked ? prev.date : '',
                  }));
                }}
                label="I have received this vaccine"
                size="md"
              />
            </div>

            {healthInformation.otherVaccinations?.length > 0 ? (
              <ul className="mt-3 divide-y divide-border-default overflow-hidden rounded-md border border-border-default bg-bg-primary">
                {healthInformation.otherVaccinations.map((vax, index) => {
                  const vaxDate = fromIsoDate(vax.date);
                  return (
                    <li
                      key={`${vax.name}-${index}`}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-body-sm font-medium text-fg-primary">{vax.name}</p>
                          <Badge
                            size="lg"
                            variant={vax.vaccinated ? 'success' : 'gray'}
                            fill="subtle"
                          >
                            {vax.vaccinated ? 'Vaccinated' : 'Not vaccinated'}
                          </Badge>
                        </div>
                        {vaxDate ? (
                          <p className="mt-1 text-body-sm tabular-nums text-fg-secondary">
                            {vaxDate.toLocaleDateString('en-AU')}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        type="button"
                        variant="tertiary"
                        size="sm"
                        destructive
                        className="cursor-pointer"
                        leadingIcon={<Trash2 aria-hidden="true" />}
                        onClick={() => handleRemoveVaccination(index, vax.name)}
                      >
                        Remove
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </Section>

        <div className="grid items-start gap-4 md:grid-cols-2">
          <Section
            id="physical-abilities"
            icon={Shield}
            title="Physical abilities"
            description="Physical demands and any workplace adjustments."
          >
            <div className="flex flex-col divide-y divide-border-default">
              <div className="pb-5">
                <YesNoControl
                  name="canLiftPatients"
                  label="Can you meet the physical requirements of this role?"
                  required
                  value={healthInformation.canLiftPatients}
                  onChange={setBooleanField}
                  error={formErrors.canLiftPatients}
                  hint="Lifting, standing, and assisting with mobility."
                />
              </div>

              <div className="pt-5">
                <YesNoControl
                  name="requiresSpecialAccommodation"
                  label="Do you need special accommodations or adjustments?"
                  required
                  value={healthInformation.requiresSpecialAccommodation}
                  onChange={setBooleanField}
                  error={formErrors.requiresSpecialAccommodation}
                  hint="Tell us if you need changes to shifts, equipment, or duties."
                />

                {healthInformation.requiresSpecialAccommodation === true ? (
                  <div className="mt-4 min-w-0">
                    <label htmlFor={accommodationId} className="text-body-sm font-medium text-fg-primary">
                      Accommodations needed
                      <span className="text-fg-error" aria-hidden="true"> *</span>
                    </label>
                    <textarea
                      id={accommodationId}
                      name="conditionsAffectingWork"
                      rows={3}
                      value={healthInformation.conditionsAffectingWork || ''}
                      onChange={(event) => setTextField('conditionsAffectingWork', event.target.value)}
                      placeholder="Adjustments needed to perform your role safely"
                      aria-invalid={Boolean(formErrors.conditionsAffectingWork) || undefined}
                      className={textareaClassName(Boolean(formErrors.conditionsAffectingWork))}
                    />
                    {formErrors.conditionsAffectingWork ? (
                      <p className="mt-1.5 text-body-sm text-fg-error" role="alert">
                        {formErrors.conditionsAffectingWork}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </Section>

          <Section
            id="health-clearance"
            icon={FileCheck2}
            title="Health clearance"
            description="Current health clearance certificate, if you have one."
          >
            <YesNoControl
              name="hasHealthClearance"
              label="Do you have a current health clearance certificate?"
              required
              value={healthInformation.hasHealthClearance}
              onChange={setBooleanField}
              error={formErrors.hasHealthClearance}
            />

            {healthInformation.hasHealthClearance === true ? (
              <div className="grid gap-3">
                <div className="min-w-0">
                  <p className="text-body-sm font-medium text-fg-primary">
                    Clearance date
                    <span className="text-fg-error" aria-hidden="true"> *</span>
                  </p>
                  <DateField
                    id="healthClearanceDate"
                    name="healthClearanceDate"
                    value={fromIsoDate(healthInformation.healthClearanceDate)}
                    onChange={(date) => setTextField('healthClearanceDate', toIsoDate(date) || null)}
                    disableFuture
                    error={Boolean(formErrors.healthClearanceDate)}
                    className="mt-1.5"
                  />
                  {formErrors.healthClearanceDate ? (
                    <p className="mt-1.5 text-body-sm text-fg-error" role="alert">
                      {formErrors.healthClearanceDate}
                    </p>
                  ) : null}
                </div>
                <div className="min-w-0">
                  <label htmlFor={clearanceNotesId} className="text-body-sm font-medium text-fg-primary">
                    Notes
                    <span className="font-normal text-fg-tertiary"> (optional)</span>
                  </label>
                  <textarea
                    id={clearanceNotesId}
                    name="clearanceNotes"
                    rows={3}
                    value={healthInformation.clearanceNotes || ''}
                    onChange={(event) => setTextField('clearanceNotes', event.target.value)}
                    placeholder="Anything else about your clearance"
                    className={textareaClassName(false)}
                  />
                </div>
              </div>
            ) : null}
          </Section>
        </div>

        <div className="mt-auto flex flex-col-reverse gap-3 border-t border-border-default pb-10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto"
            leadingIcon={<ArrowLeft aria-hidden="true" />}
            onClick={prevStep}
            disabled={isSaving || isLoading}
          >
            Back
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full cursor-pointer sm:w-auto"
            loading={isSaving}
            disabled={isSaving || isLoading}
            trailingIcon={isSaving ? null : <ArrowRight aria-hidden="true" />}
          >
            {isSaving ? 'Saving…' : 'Save and continue'}
          </Button>
        </div>
      </form>
    </>
  );
};

HealthInformation.propTypes = {
  onComplete: PropTypes.func,
  onError: PropTypes.func,
};

export default HealthInformation;
