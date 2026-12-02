import PropTypes from 'prop-types'
import { Button } from '../ui/button/button'

/**
 * Opt-in Enhance with AI for Document Intelligence process.
 * Off → Way 1 OCR only (fast). On → Way 2 OCR + LLM gap-fill (+ force).
 */
const OcrLlmModeToggle = ({
  enabled = false,
  onChange,
  disabled = false,
  className = '',
}) => {
  const handleClick = () => {
    if (disabled) return
    onChange?.(!enabled)
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
      <Button
        type="button"
        variant={enabled ? 'primary' : 'secondary'}
        size="md"
        className="cursor-pointer"
        disabled={disabled}
        aria-pressed={enabled}
        aria-label={
          enabled
            ? 'Enhance with AI on — click for OCR only'
            : 'Enhance with AI off — click to fill empty fields with AI after OCR'
        }
        onClick={handleClick}
      >
        {enabled ? 'Enhance with AI on' : 'Enhance with AI'}
      </Button>
      <p className="text-body-sm text-fg-secondary">
        {enabled
          ? 'Next upload: OCR + AI gap-fill (forced fresh run). AI never overwrites OCR values.'
          : 'Next upload: OCR only (faster). Turn on to fill empty fields with AI.'}
      </p>
    </div>
  )
}

OcrLlmModeToggle.propTypes = {
  enabled: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  className: PropTypes.string,
}

export default OcrLlmModeToggle
