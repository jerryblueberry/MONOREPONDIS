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

const PREDEFINED_INSURANCE_TYPES = [
  'Comprehensive',
  'Third Party Property',
  'CTP (Compulsory Third Party)',
];

const INSURANCE_ALIASES = [
  { match: /comprehensive/i, value: 'Comprehensive' },
  { match: /third\s*party\s*property|tppd|third\s*party(?!\s*bodily)/i, value: 'Third Party Property' },
  { match: /\bctp\b|compulsory\s*third\s*party/i, value: 'CTP (Compulsory Third Party)' },
];

const resolveInsuranceSelectValue = (raw) => {
  let stringValue = raw;
  if (Array.isArray(raw) && raw.length > 0) {
    stringValue = raw[0];
  }
  if (typeof stringValue !== 'string' || !stringValue.trim()) {
    return { isCustom: false, selectValue: undefined, customText: '', formValue: undefined };
  }

  const text = stringValue.trim();
  if (text.startsWith('Other|')) {
    return {
      isCustom: true,
      selectValue: 'Other',
      customText: text.slice(6),
      formValue: text,
    };
  }

  const exact = PREDEFINED_INSURANCE_TYPES.find(
    (option) => option.toLowerCase() === text.toLowerCase(),
  );
  if (exact) {
    return { isCustom: false, selectValue: exact, customText: '', formValue: exact };
  }

  for (const alias of INSURANCE_ALIASES) {
    if (alias.match.test(text)) {
      return {
        isCustom: false,
        selectValue: alias.value,
        customText: '',
        formValue: alias.value,
      };
    }
  }

  // OCR / free-text cover types that are not in the preset list
  return {
    isCustom: true,
    selectValue: 'Other',
    customText: text,
    formValue: `Other|${text}`,
  };
};

const parseBackendInsuranceValue = (value) => {
  const resolved = resolveInsuranceSelectValue(value);
  return {
    isCustom: resolved.isCustom,
    selectValue: resolved.selectValue,
    customText: resolved.customText,
  };
};

const RenderInsuranceField = ({
  showCustomInsurance,
  setShowCustomInsurance,
  customInsuranceValue,
  setCustomInsuranceValue,
  certForm,
  customInsuranceInputRef,
}) => {
  const handleInsuranceTypeChange = (value) => {
    if (value === 'Other') {
      setShowCustomInsurance(true);
      certForm.setFieldsValue({ insuranceType: 'Other' });
      setTimeout(() => {
        customInsuranceInputRef?.current?.focus?.();
      }, 0);
      return;
    }

    setShowCustomInsurance(false);
    setCustomInsuranceValue('');
    certForm.setFieldsValue({ insuranceType: value });
  };

  const handleSaveCustomInsurance = () => {
    if (!customInsuranceValue.trim()) return;
    certForm.setFieldsValue({ insuranceType: `Other|${customInsuranceValue.trim()}` });
    setShowCustomInsurance(false);
    setCustomInsuranceValue('');
  };

  const handleCancelCustomInsurance = () => {
    certForm.setFieldsValue({ insuranceType: undefined });
    setShowCustomInsurance(false);
    setCustomInsuranceValue('');
  };

  const handleEditCustomInsurance = () => {
    const currentValue = certForm.getFieldValue('insuranceType');
    const { isCustom, customText } = parseBackendInsuranceValue(currentValue);
    if (!isCustom) return;
    setCustomInsuranceValue(customText);
    setShowCustomInsurance(true);
    setTimeout(() => {
      customInsuranceInputRef?.current?.focus?.();
    }, 0);
  };

  const handleRemoveCustomInsurance = () => {
    certForm.setFieldsValue({ insuranceType: undefined });
    setShowCustomInsurance(false);
    setCustomInsuranceValue('');
  };

  const insuranceValue = Form.useWatch('insuranceType', certForm);
  const resolvedInsurance = resolveInsuranceSelectValue(insuranceValue);
  const {
    isCustom: isCustomInsurance,
    selectValue: selectDisplayValue,
    customText: customInsuranceText,
  } = resolvedInsurance;

  // Normalize OCR arrays / raw cover strings into the form shape the select expects
  React.useEffect(() => {
    if (!insuranceValue || !resolvedInsurance.formValue) return;
    if (insuranceValue === resolvedInsurance.formValue) return;
    certForm.setFieldsValue({ insuranceType: resolvedInsurance.formValue });
  }, [certForm, insuranceValue, resolvedInsurance.formValue]);

  return (
    <>
      <Form.Item
        label="Insurance type"
        required
        tooltip="Select your insurance type. If not listed, choose Other to add your own."
      >
        <SelectV2
          value={selectDisplayValue}
          onValueChange={handleInsuranceTypeChange}
        >
          <SelectTriggerV2
            size="lg"
            aria-label="Insurance type"
            className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary"
          >
            <SelectValue placeholder="Select insurance type" />
          </SelectTriggerV2>
          <SelectContentV2>
            {PREDEFINED_INSURANCE_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {type}
              </SelectItem>
            ))}
            <SelectItem value="Other">Other</SelectItem>
          </SelectContentV2>
        </SelectV2>
      </Form.Item>

      <Form.Item
        name="insuranceType"
        hidden
        rules={[
          {
            validator: (_, value) => {
              if (!value || value === 'Other') {
                return Promise.reject(new Error('Please select or enter your insurance type'));
              }
              return Promise.resolve();
            },
          },
        ]}
      >
        <Input />
      </Form.Item>

      {showCustomInsurance ? (
        <div className="mb-4 flex flex-col gap-3 rounded-md border border-border-default bg-bg-secondary p-4">
          <div className="min-w-0">
            <p className="text-body-sm font-medium text-fg-primary">Enter your insurance type</p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Use the name exactly as it appears on your document.
            </p>
          </div>
          <Input
            ref={customInsuranceInputRef}
            size="lg"
            placeholder="Type your insurance type"
            value={customInsuranceValue}
            maxLength={50}
            autoFocus
            className="w-full bg-bg-primary"
            onChange={(event) => setCustomInsuranceValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                handleSaveCustomInsurance();
              }
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              className="cursor-pointer"
              disabled={!customInsuranceValue.trim()}
              onClick={handleSaveCustomInsurance}
            >
              Save
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              onClick={handleCancelCustomInsurance}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {isCustomInsurance && !showCustomInsurance ? (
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
              <p className="text-body-md font-medium text-fg-primary">{customInsuranceText}</p>
              <Badge size="lg" variant="brand" fill="subtle">Custom</Badge>
            </div>
            <p className="mt-1 text-body-sm text-fg-secondary">
              Saved as your insurance type for this certification.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="cursor-pointer"
                leadingIcon={<Pencil aria-hidden="true" />}
                onClick={handleEditCustomInsurance}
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
                onClick={handleRemoveCustomInsurance}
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

export default RenderInsuranceField;
