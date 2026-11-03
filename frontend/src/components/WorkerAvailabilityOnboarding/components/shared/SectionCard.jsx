import React from 'react';
import PropTypes from 'prop-types';
import { cn } from '../../../../lib/cn';

const SectionCard = ({ children, error = false, className }) => (
  <div
    className={cn(
      'rounded-md border bg-bg-primary p-4 sm:p-6',
      error ? 'border-border-error' : 'border-border-default',
      className,
    )}
  >
    {children}
  </div>
);

SectionCard.propTypes = {
  children: PropTypes.node.isRequired,
  error: PropTypes.bool,
  className: PropTypes.string,
  theme: PropTypes.object,
};

export default React.memo(SectionCard);
