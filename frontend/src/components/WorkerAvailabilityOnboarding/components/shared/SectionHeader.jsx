import React from 'react';
import PropTypes from 'prop-types';

const SectionHeader = ({ icon: Icon, title, subtitle }) => (
  <div className="mb-6 flex items-start gap-3">
    {Icon ? (
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-bg-brand-subtle text-fg-brand">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
    ) : null}
    <div className="min-w-0">
      <h2 className="text-body-md font-medium text-fg-primary">{title}</h2>
      {subtitle ? <p className="mt-1 text-body-sm text-fg-secondary">{subtitle}</p> : null}
    </div>
  </div>
);

SectionHeader.propTypes = {
  icon: PropTypes.elementType,
  iconColor: PropTypes.string,
  iconBg: PropTypes.string,
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string,
  step: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

export default React.memo(SectionHeader);
