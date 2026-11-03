import React from 'react';
import { Form } from 'antd';
import { BadgeCheck, Pencil, Trash2 } from 'lucide-react';
import { Input } from '../ui/input/input';
import { Button } from '../ui/button/button';
import { Badge } from '../ui/badge/badge';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../ui/select/select';

const parseBackendDegreeValue = (value) => {
  let stringValue = value;
  if (Array.isArray(value) && value.length > 0) {
    stringValue = value[0];
  }

  if (typeof stringValue === 'string' && stringValue.startsWith('Other|')) {
    return {
      isCustom: true,
      selectValue: 'Other',
      customText: stringValue.slice(6),
    };
  }

  return {
    isCustom: false,
    selectValue: stringValue || undefined,
    customText: '',
  };
};

const RenderEducationFields = ({
  certType,
  showCustomDegree,
  setShowCustomDegree,
  customDegreeValue,
  setCustomDegreeValue,
  certForm,
  customDegreeInputRef,
}) => {
  if (!certType.isEducation) return null;

  const degreeOptions = certType.educationSetting?.degreeOptions || [];
  const allDegreeOptions = [...degreeOptions, 'Other'];

  const handleDegreeChange = (value) => {
    if (value === 'Other') {
      setShowCustomDegree(true);
      certForm.setFieldsValue({ degreeSelect: 'Other', degree: 'Other' });
      setTimeout(() => {
        customDegreeInputRef?.current?.focus?.();
      }, 0);
      return;
    }

    setShowCustomDegree(false);
    setCustomDegreeValue('');
    certForm.setFieldsValue({ degreeSelect: value, degree: value });
  };

  const handleSaveCustomDegree = () => {
    if (!customDegreeValue.trim()) return;
    certForm.setFieldsValue({
      degreeSelect: 'Other',
      degree: `Other|${customDegreeValue.trim()}`,
    });
    setShowCustomDegree(false);
    setCustomDegreeValue('');
  };

  const handleCancelCustomDegree = () => {
    const current = certForm.getFieldValue('degree');
    if (typeof current === 'string' && current.startsWith('Other|')) {
      certForm.setFieldsValue({ degreeSelect: undefined, degree: undefined });
    } else {
      certForm.setFieldsValue({ degreeSelect: undefined, degree: undefined });
    }
    setShowCustomDegree(false);
    setCustomDegreeValue('');
  };

  const handleEditCustomDegree = () => {
    const currentValue = certForm.getFieldValue('degree');
    const { isCustom, customText } = parseBackendDegreeValue(currentValue);
    if (!isCustom) return;
    setCustomDegreeValue(customText);
    setShowCustomDegree(true);
    certForm.setFieldsValue({ degreeSelect: 'Other', degree: `Other|${customText}` });
    setTimeout(() => {
      customDegreeInputRef?.current?.focus?.();
    }, 0);
  };

  const handleRemoveCustomDegree = () => {
    certForm.setFieldsValue({ degreeSelect: undefined, degree: undefined });
    setShowCustomDegree(false);
    setCustomDegreeValue('');
  };

  const degreeValue = Form.useWatch('degree', certForm);
  const degreeSelectValue = Form.useWatch('degreeSelect', certForm);
  const {
    isCustom: isCustomDegree,
    selectValue: selectDisplayValue,
    customText: customDegreeText,
  } = parseBackendDegreeValue(degreeValue);

  const selectValue = degreeSelectValue || selectDisplayValue || undefined;

  return (
    <>
      <Form.Item
        label="Degree"
        required
        tooltip="Select your qualification from the list. If not listed, choose Other."
      >
        <SelectV2 value={selectValue} onValueChange={handleDegreeChange}>
          <SelectTriggerV2
            size="lg"
            aria-label="Degree"
            className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary"
          >
            <SelectValue placeholder="Select your degree" />
          </SelectTriggerV2>
          <SelectContentV2>
            {allDegreeOptions.map((degree) => (
              <SelectItem key={degree} value={degree}>
                {degree}
              </SelectItem>
            ))}
          </SelectContentV2>
        </SelectV2>
      </Form.Item>

      <Form.Item
        name="degree"
        hidden
        rules={[
          {
            validator: (_, value) => {
              if (!value || value === 'Other') {
                return Promise.reject(new Error('Please select or enter your degree'));
              }
              return Promise.resolve();
            },
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Form.Item name="degreeSelect" hidden>
        <Input />
      </Form.Item>

      {showCustomDegree ? (
        <div className="mb-4 flex flex-col gap-3 rounded-md border border-border-default bg-bg-secondary p-4">
          <div className="min-w-0">
            <p className="text-body-sm font-medium text-fg-primary">Enter your degree</p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Use the name exactly as it appears on your certificate.
            </p>
          </div>
          <Input
            ref={customDegreeInputRef}
            size="lg"
            placeholder="Type your degree name"
            value={customDegreeValue}
            maxLength={50}
            autoFocus
            className="w-full bg-bg-primary"
            onChange={(event) => setCustomDegreeValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleSaveCustomDegree();
              }
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              className="cursor-pointer"
              disabled={!customDegreeValue.trim()}
              onClick={handleSaveCustomDegree}
            >
              Save
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              onClick={handleCancelCustomDegree}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {isCustomDegree && !showCustomDegree ? (
        <div
          role="status"
          className="mb-4 flex items-start gap-3 rounded-md border border-border-default bg-bg-primary px-4 py-3"
        >
          <span
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-bg-success-subtle text-fg-success"
            aria-hidden="true"
          >
            <BadgeCheck className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-body-md font-medium text-fg-primary">{customDegreeText}</p>
              <Badge size="lg" variant="brand" fill="subtle">Custom</Badge>
            </div>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Saved as your degree for this certification.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="cursor-pointer"
                leadingIcon={<Pencil aria-hidden="true" />}
                onClick={handleEditCustomDegree}
              >
                Edit
              </Button>
              <Button
                type="button"
                variant="tertiary"
                size="sm"
                destructive
                className="cursor-pointer"
                leadingIcon={<Trash2 aria-hidden="true" />}
                onClick={handleRemoveCustomDegree}
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

export default RenderEducationFields;
