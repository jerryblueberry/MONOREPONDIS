import React from 'react';
import PropTypes from 'prop-types';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Button } from '../../ui/button/button';

const FormActions = ({
  onBack,
  isPending = false,
  disabled = false,
  backText = 'Back',
  submitText = 'Next: Certifications',
  pendingText = 'Saving availability',
  showSubmitTrailingIcon = true,
}) => (
  <div className="mt-auto flex flex-col-reverse gap-3 border-t border-border-default pb-10 pt-6 sm:flex-row sm:items-center sm:justify-between">
    <Button
      type="button"
      variant="secondary"
      size="lg"
      className="w-full cursor-pointer sm:w-auto"
      leadingIcon={<ArrowLeft aria-hidden="true" />}
      onClick={onBack}
      disabled={isPending || disabled}
    >
      {backText}
    </Button>
    <Button
      type="submit"
      variant="primary"
      size="lg"
      className="w-full cursor-pointer sm:w-auto"
      loading={isPending}
      disabled={isPending || disabled}
      trailingIcon={isPending || !showSubmitTrailingIcon ? null : <ArrowRight aria-hidden="true" />}
    >
      {isPending ? pendingText : submitText}
    </Button>
  </div>
);

FormActions.propTypes = {
  onBack: PropTypes.func.isRequired,
  isPending: PropTypes.bool,
  disabled: PropTypes.bool,
  backText: PropTypes.string,
  submitText: PropTypes.string,
  pendingText: PropTypes.string,
  showSubmitTrailingIcon: PropTypes.bool,
};

export default React.memo(FormActions);
