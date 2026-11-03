import { useCallback, useEffect, useState } from 'react';
import PropTypes from 'prop-types';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { FormDrawer } from '../../../ui/dialog';
import { Button } from '../../../ui/button/button';
import { TextField } from '../../../ui/fields';
import { DateField } from '../../../ui/fields/DateField';
import { Checkbox } from '../../../ui/checkbox/checkbox';
import RichTextField from '../../../ui/rich-text/RichTextField';
import { updateWorkHistorySection } from '../../../../api/axios';
import { applyWorkHistorySectionToOnboardingCache } from './workHistoryCache';

const emptyJob = () => ({
  title: '',
  company: '',
  location: '',
  startDate: null,
  endDate: null,
  current: false,
  description: '',
});

const toDateValue = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const WorkExperienceEditDrawer = ({
  open,
  onClose,
  initialWorkHistory = [],
  focusIndex = null,
  onSaveSuccess = null,
}) => {
  const queryClient = useQueryClient();
  const [workHistory, setWorkHistory] = useState([]);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState('');
  const [expanded, setExpanded] = useState(() => new Set([0]));
  useEffect(() => {
    if (!open) return;
    const formatted = (Array.isArray(initialWorkHistory) ? initialWorkHistory : []).map((job) => ({
      title: job.title || '',
      company: job.company || '',
      location: job.location || '',
      startDate: toDateValue(job.startDate),
      endDate: toDateValue(job.endDate),
      current: Boolean(job.current || job.currentlyWorking),
      description: job.description || '',
    }));
    const initial = formatted.length > 0 ? formatted : [emptyJob()];
    setWorkHistory(initial);
    const startExpanded = typeof focusIndex === 'number' && focusIndex >= 0 && focusIndex < initial.length
      ? focusIndex
      : 0;
    setExpanded(new Set([startExpanded]));
    setErrors({});
    setBanner('');
  }, [open, initialWorkHistory, focusIndex]);

  const handleAccordionChange = useCallback((index) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const handleChange = useCallback((index, field, value) => {
    setWorkHistory((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      if (field === 'current' && value) updated[index].endDate = null;
      return updated;
    });
    const errorKey = `job${index}_${field}`;
    setErrors((prev) => {
      if (!prev[errorKey]) return prev;
      const next = { ...prev };
      delete next[errorKey];
      return next;
    });
  }, []);

  const handleAdd = useCallback(() => {
    setWorkHistory((prev) => {
      const nextIndex = prev.length;
      setExpanded((exp) => new Set([...exp, nextIndex]));
      requestAnimationFrame(() => {
        setTimeout(() => document.getElementById(`job-${nextIndex}-title`)?.focus?.(), 120);
      });
      return [...prev, emptyJob()];
    });
  }, []);

  const handleRemove = useCallback((index) => {
    setWorkHistory((prev) => {
      if (prev.length <= 1) {
        toast.error('At least one work experience is required');
        return prev;
      }
      return prev.filter((_, i) => i !== index);
    });
    setExpanded((prev) => {
      const next = new Set();
      prev.forEach((idx) => {
        if (idx < index) next.add(idx);
        else if (idx > index) next.add(idx - 1);
      });
      return next;
    });
    setErrors((prev) => {
      const next = { ...prev };
      Object.keys(next).forEach((key) => {
        if (key.startsWith(`job${index}_`)) delete next[key];
      });
      return next;
    });
  }, []);

  const validateForm = useCallback(() => {
    const nextErrors = {};
    if (workHistory.length === 0) {
      nextErrors.general = 'At least one work experience is required';
      setErrors(nextErrors);
      return false;
    }
    workHistory.forEach((job, index) => {
      if (!job.title?.trim()) nextErrors[`job${index}_title`] = 'Job title is required';
      if (!job.company?.trim()) nextErrors[`job${index}_company`] = 'Company name is required';
      if (!job.startDate) nextErrors[`job${index}_startDate`] = 'Start date is required';
      if (!job.current && !job.endDate) {
        nextErrors[`job${index}_endDate`] = 'End date is required for past positions';
      }
      if (job.startDate && job.endDate && !job.current) {
        const start = new Date(job.startDate);
        const end = new Date(job.endDate);
        if (end < start) nextErrors[`job${index}_endDate`] = 'End date must be after start date';
      }
    });
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }, [workHistory]);

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    setBanner('');
    setErrors({});
    onClose?.();
  }, [isSubmitting, onClose]);

  const handleSubmit = useCallback(async () => {
    if (!validateForm()) {
      setBanner('Please fix the errors before saving');
      return;
    }
    setIsSubmitting(true);
    setBanner('');
    try {
      const transformedData = workHistory.map((job) => ({
        title: job.title.trim(),
        company: job.company.trim(),
        location: job.location?.trim() || '',
        startDate: job.startDate ? new Date(job.startDate).toISOString().split('T')[0] : '',
        endDate: job.current
          ? null
          : (job.endDate ? new Date(job.endDate).toISOString().split('T')[0] : null),
        current: Boolean(job.current),
        description: job.description?.trim() || '',
      }));
      const response = await updateWorkHistorySection('workHistory', transformedData);
      if (response.data.success) {
        applyWorkHistorySectionToOnboardingCache(queryClient, 'workHistory', {
          workHistory: response.data.data?.workHistory || transformedData,
          profileCompletion: response.data.data?.profileCompletion,
        });
        toast.success('Work experience updated successfully');
        onSaveSuccess?.();
        onClose?.();
      }
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || 'Failed to update work experience';
      setBanner(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }, [workHistory, validateForm, queryClient, onSaveSuccess, onClose]);

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => { if (!next) handleClose(); }}
      title="Edit work experience"
      description="Roles clients and employers review with your profile."
      onClose={handleClose}
      closeDisabled={isSubmitting}
      banner={banner ? (
        <p role="alert" className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6">
          {banner}
        </p>
      ) : null}
      footer={(
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={handleClose}
            disabled={isSubmitting}
            className="w-full cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full cursor-pointer"
          >
            {isSubmitting ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      )}
    >
      <div className="flex flex-col gap-4">
        {errors.general ? (
          <p className="text-body-sm text-fg-error" role="alert">{errors.general}</p>
        ) : null}

        {workHistory.map((job, index) => {
          const isExpanded = expanded.has(index);
          const heading = job.title?.trim() || `Position ${index + 1}`;
          const sub = job.company?.trim() || 'Company not set';
          return (
            <div
              key={`job-${index}`}
              id={`work-experience-panel-${index}`}
              className="overflow-hidden rounded-sm border border-border-default"
            >
              <div className="flex items-center gap-2 border-b border-border-default bg-bg-secondary px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => handleAccordionChange(index)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  aria-expanded={isExpanded}
                >
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-fg-secondary transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-body-md font-medium text-fg-primary">{heading}</span>
                    <span className="block truncate text-body-sm text-fg-secondary">{sub}</span>
                  </span>
                </button>
                {workHistory.length > 1 ? (
                  <Button
                    type="button"
                    variant="tertiary"
                    size="md"
                    leadingIcon={<Trash2 aria-hidden="true" />}
                    onClick={() => handleRemove(index)}
                    disabled={isSubmitting}
                    className="cursor-pointer text-fg-error hover:bg-bg-error-subtle hover:text-fg-error"
                  >
                    Remove
                  </Button>
                ) : null}
              </div>

              {isExpanded ? (
                <div className="flex flex-col gap-4 px-3 py-4 sm:px-4">
                  <TextField
                    id={`job-${index}-title`}
                    label="Job title"
                    required
                    value={job.title}
                    onChange={(event) => handleChange(index, 'title', event.target.value)}
                    disabled={isSubmitting}
                    error={errors[`job${index}_title`]}
                  />
                  <TextField
                    label="Company"
                    required
                    value={job.company}
                    onChange={(event) => handleChange(index, 'company', event.target.value)}
                    disabled={isSubmitting}
                    error={errors[`job${index}_company`]}
                  />
                  <TextField
                    label="Location"
                    value={job.location}
                    onChange={(event) => handleChange(index, 'location', event.target.value)}
                    disabled={isSubmitting}
                  />
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                      <p className="text-body-sm font-medium text-fg-primary">
                        Start date
                        <span className="text-fg-error" aria-hidden="true"> *</span>
                      </p>
                      <DateField
                        id={`job-${index}-startDate`}
                        value={job.startDate}
                        onChange={(next) => handleChange(index, 'startDate', next)}
                        disableFuture
                        disabled={isSubmitting}
                        error={Boolean(errors[`job${index}_startDate`])}
                      />
                      {errors[`job${index}_startDate`] ? (
                        <p className="text-body-sm text-fg-error" role="alert">
                          {errors[`job${index}_startDate`]}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <p className="text-body-sm font-medium text-fg-primary">
                        End date
                        {!job.current ? (
                          <span className="text-fg-error" aria-hidden="true"> *</span>
                        ) : null}
                      </p>
                      <DateField
                        id={`job-${index}-endDate`}
                        value={job.current ? null : job.endDate}
                        onChange={(next) => handleChange(index, 'endDate', next)}
                        disableFuture
                        minDate={job.startDate || undefined}
                        disabled={isSubmitting || job.current}
                        error={Boolean(errors[`job${index}_endDate`])}
                      />
                      {errors[`job${index}_endDate`] ? (
                        <p className="text-body-sm text-fg-error" role="alert">
                          {errors[`job${index}_endDate`]}
                        </p>
                      ) : (
                        <p className="text-body-sm text-fg-secondary">
                          {job.current ? 'Leave empty while you work here.' : 'Required for past roles.'}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex min-h-11 items-center rounded-sm border border-border-default bg-bg-secondary px-3">
                    <Checkbox
                      checked={Boolean(job.current)}
                      onCheckedChange={(checked) => handleChange(index, 'current', Boolean(checked))}
                      label="I currently work here"
                      size="md"
                      disabled={isSubmitting}
                    />
                  </div>
                  <RichTextField
                    id={`job-${index}-description`}
                    label="Job description"
                    placeholder="E.g., worked as a support worker in a nursing home, provided personal care and assistance to residents ..."
                    value={job.description || ''}
                    onChange={(content) => handleChange(index, 'description', content)}
                    maxLength={500}
                    disabled={isSubmitting}
                    error={errors[`job${index}_description`] || ''}
                    editorClassName="[&_.ql-editor]:min-h-40"
                  />
                </div>
              ) : null}
            </div>
          );
        })}

        <Button
          type="button"
          variant="secondary"
          size="lg"
          leadingIcon={<Plus aria-hidden="true" />}
          onClick={handleAdd}
          disabled={isSubmitting}
          className="w-full cursor-pointer"
        >
          Add another position
        </Button>
      </div>
    </FormDrawer>
  );
};

WorkExperienceEditDrawer.propTypes = {
  open: PropTypes.bool,
  onClose: PropTypes.func,
  initialWorkHistory: PropTypes.array,
  focusIndex: PropTypes.number,
  onSaveSuccess: PropTypes.func,
};

export default WorkExperienceEditDrawer;
