import React from 'react';
import PropTypes from 'prop-types';

const TipBox = ({ text }) => (
  <p className="rounded-md border border-border-default bg-bg-secondary px-3 py-2 text-body-sm text-fg-secondary">
    {text}
  </p>
);

TipBox.propTypes = {
  color: PropTypes.string,
  text: PropTypes.string.isRequired,
};

export default React.memo(TipBox);
