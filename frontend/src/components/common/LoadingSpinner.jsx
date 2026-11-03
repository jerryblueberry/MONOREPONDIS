import PropTypes from 'prop-types';
import LogoImg from '../../assets/aecus-logo.png';
import { cn } from '../../lib/cn';

const sizeMap = {
  xs: 'size-4 border-2',
  sm: 'size-5 border-2',
  md: 'size-8 border-2',
  lg: 'size-10 border-[3px] sm:size-11',
  xl: 'size-12 border-[3px] sm:size-14',
};

const logoSizeMap = {
  sm: 'h-9 w-auto max-w-[7.5rem] sm:h-10',
  md: 'h-11 w-auto max-w-[9rem] sm:h-14 sm:max-w-[10rem]',
  lg: 'h-14 w-auto max-w-[11rem] sm:h-16 sm:max-w-[12rem]',
};

/**
 * Shared loading indicator.
 * Full-page uses a light branded composition; inline stays compact.
 */
const LoadingSpinner = ({
  size = 'lg',
  fullPage = false,
  showLogo = true,
  logoSize = 'md',
  logoUrl = LogoImg,
  text = 'Loading…',
  className = '',
  // Kept for callers; ignored so old props do not break.
  color: _color,
  variant: _variant,
  overlayOpacity: _overlayOpacity,
  gradientColors: _gradientColors,
  zIndex: _zIndex,
}) => {
  const content = (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        fullPage ? 'w-full max-w-sm gap-5 px-4 sm:gap-6 sm:px-6' : 'gap-3',
        !fullPage && className,
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      {showLogo ? (
        <div className={cn('relative flex items-center justify-center', fullPage && 'mb-1')}>
          {fullPage ? (
            <span
              className="absolute inset-0 -m-5 rounded-full bg-bg-brand-subtle/60 blur-2xl sm:-m-6"
              aria-hidden="true"
            />
          ) : null}
          <img
            src={logoUrl}
            alt=""
            className={cn(
              'relative object-contain',
              logoSizeMap[logoSize] || logoSizeMap.md,
            )}
          />
        </div>
      ) : null}

      <div
        className={cn(
          'relative flex items-center justify-center',
          fullPage ? 'size-16 sm:size-[4.5rem]' : 'size-11',
        )}
        aria-hidden="true"
      >
        {fullPage ? (
          <>
            <span className="absolute inset-0 rounded-full border border-border-default" />
            <span className="absolute inset-1 animate-pulse rounded-full bg-bg-brand-subtle/50" />
          </>
        ) : null}
        <div
          className={cn(
            'relative animate-spin rounded-full border-border-strong border-t-border-brand',
            sizeMap[size] || sizeMap.lg,
          )}
        />
      </div>

      {text ? (
        <p
          className={cn(
            fullPage
              ? 'text-body-md font-medium text-fg-primary'
              : 'text-body-sm text-fg-secondary',
          )}
        >
          {text}
        </p>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );

  if (!fullPage) return content;

  return (
    <div
      className={cn(
        'relative flex min-h-dvh w-full items-center justify-center overflow-hidden bg-bg-secondary px-4 py-10 sm:px-6',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--color-bg-brand-subtle)_0%,transparent_58%)] opacity-80"
        aria-hidden="true"
      />
      <div className="relative z-10">{content}</div>
    </div>
  );
};

LoadingSpinner.propTypes = {
  size: PropTypes.oneOf(['xs', 'sm', 'md', 'lg', 'xl']),
  color: PropTypes.string,
  variant: PropTypes.string,
  fullPage: PropTypes.bool,
  showLogo: PropTypes.bool,
  logoSize: PropTypes.oneOf(['sm', 'md', 'lg']),
  logoUrl: PropTypes.string,
  text: PropTypes.string,
  overlayOpacity: PropTypes.number,
  gradientColors: PropTypes.arrayOf(PropTypes.string),
  zIndex: PropTypes.number,
  className: PropTypes.string,
};

export default LoadingSpinner;
