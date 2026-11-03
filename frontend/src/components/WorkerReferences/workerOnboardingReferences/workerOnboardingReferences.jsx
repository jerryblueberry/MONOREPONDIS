import React, { useCallback, useMemo, useEffect, useRef } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Chip,
  Alert,
  AlertTitle,
  Button,
  IconButton,
  Collapse,
  Stack,
  Divider,
  useTheme,
  useMediaQuery,
  alpha,
  LinearProgress,
  Fade,
} from '@mui/material';
import {
  Warning as WarningIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Clear as ClearIcon,
  Verified as VerifiedIcon,
} from '@mui/icons-material';
import { TextField } from '../../ui/fields';
import { PhoneNumberField, phoneFieldError, splitStoredPhone, toE164 } from '../../ui/fields/PhoneField';

const WorkerOnboardingReferences = ({
  references,
  formErrors,
  expandedReference,
  onAddReference,
  onRemoveReference,
  onUpdateReference,
  onToggleExpandReference,
  formatAustralianPhone,
  maxReferences = 2,
}) => {
  const theme = useTheme();
  const fieldChrome = 'bg-bg-secondary focus-within:bg-bg-primary';
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const isTablet = useMediaQuery(theme.breakpoints.down('md'));
  const hasInitialized = useRef(false); // Prevents duplicate initialization

  // Validators
  const isValidEmail = useCallback((email) => {
    if (!email) return false;
    const re = /^(?:[a-zA-Z0-9_'^&+\-])+(?:\.(?:[a-zA-Z0-9_'^&+\-])+)*@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;
    return re.test(String(email).trim());
  }, []);

  const isValidName = useCallback((name) => {
    const n = (name || '').trim();
    if (n.length < 2) return false;
    return /^[\p{L} .'-]{2,}$/u.test(n);
  }, []);

  const duplicateIndexSets = useMemo(() => {
    const emails = references.map(r => (r?.email || '').trim().toLowerCase());
    const phones = references.map((reference) => {
      const { country, national } = splitStoredPhone(reference?.phone, reference?.phoneCountry);
      return toE164(country, national) || '';
    });
    const names = references.map(r => (r?.name || '').trim().toLowerCase());

    const duplicateIndices = (arr) => {
      return arr
        .map((v, i) => ({ v, i }))
        .filter(({ v }, _, a) => v && a.filter(x => x.v === v).length > 1)
        .map(({ i }) => i);
    };

    return {
      email: new Set(duplicateIndices(emails)),
      phone: new Set(duplicateIndices(phones)),
      name: new Set(duplicateIndices(names)),
    };
  }, [references]);
  
  const displayPhone = useCallback((phone, phoneCountry) => {
    const { country, national, } = splitStoredPhone(phone, phoneCountry);
    const e164 = toE164(country, national);
    return e164 || national;
  }, []);

  // Always show up to maxReferences (fill with empty objects if needed)
  // MUST be defined before useEffect that uses it
  const filledReferences = useMemo(() => {
    return Array.from({ length: maxReferences }).map((_, i) =>
      references[i] || { name: '', position: '', company: '', phone: '', email: '' }
    );
  }, [references, maxReferences]);
  
  const allComplete = useMemo(() => {
    return filledReferences.every((ref) => {
      const { country, national } = splitStoredPhone(ref.phone, ref.phoneCountry);
      return ref.name && ref.position && ref.company && toE164(country, national) && ref.email;
    });
  }, [filledReferences]);

  // SaaS-Level Best Practice: Ensure first reference accordion is always open initially
  // Production-ready UX: User sees form fields immediately, no extra clicks needed
  // Similar to work experience - first reference (index 0) should be expanded on initial render
  useEffect(() => {
    // Only expand if we have references and the first one isn't already expanded
    // This ensures the first mandatory reference is always visible
    if (filledReferences && filledReferences.length > 0 && (expandedReference === null || expandedReference !== 0)) {
      // Immediate expansion - accordion opens instantly showing all required fields
      // This focuses user attention on the mandatory reference
      // Only do this once on initial mount
      if (!hasInitialized.current) {
        hasInitialized.current = true;
        onToggleExpandReference(0);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filledReferences?.length]); // Trigger when references are loaded

  // Memoize error calculations for performance - SaaS-level optimization
  const getReferenceErrors = useCallback((index) => {
    if (!formErrors || typeof formErrors !== 'object') return {};
    return Object.keys(formErrors)
      .filter((key) => key.startsWith(`ref${index}_`))
      .reduce((acc, key) => {
        acc[key.replace(`ref${index}_`, '')] = formErrors[key];
        return acc;
      }, {});
  }, [formErrors]);
  
  // Removed unused progress calculations

  // Enhanced status calculation
  const getStatus = (ref, idx) => {
    const hasErrors = ['name', 'position', 'company', 'phone', 'email'].some(field => 
      formErrors?.[`ref${idx}_${field}`]
    );
    const { country, national } = splitStoredPhone(ref.phone, ref.phoneCountry);
    const isComplete = ref.name && ref.position && ref.company && toE164(country, national) && ref.email;
    const hasContent = Object.values(ref).some(value => value && value.trim());

    if (hasErrors) return 'error';
    if (isComplete) return 'complete';
    if (hasContent) return 'incomplete';
    return 'empty';
  };

  const getStatusConfig = (status) => {
    const configs = {
      complete: {
        color: theme.palette.success.main,
        label: 'Complete',
        chipColor: 'success',
      },
      error: {
        color: theme.palette.error.main,
        label: 'Has Errors',
        chipColor: 'error',
      },
      incomplete: {
        color: theme.palette.warning.main,
        label: 'Incomplete',
        chipColor: 'warning',
      },
      empty: {
        color: theme.palette.grey[400],
        label: 'Add Reference',
        chipColor: 'default',
      },
    };
    return configs[status];
  };

  return (
    <Box sx={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      '& .MuiFormLabel-asterisk': { color: 'var(--color-fg-error)' },
    }}>
      <Box sx={{ mb: { xs: 2, sm: 2.5 }, width: '100%' }}>
        <Box sx={{
          display: 'flex',
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          gap: { xs: 1.5, sm: 2 },
          flexWrap: 'wrap',
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, minWidth: 0 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="h6"
                sx={{
                  fontWeight: 600,
                  color: 'text.primary',
                  fontSize: { xs: '1rem', sm: '1.125rem', md: '1.25rem' },
                  lineHeight: 1.3,
                  letterSpacing: '-0.015em',
                  mb: 0.5,
                }}
              >
                Professional References
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontSize: { xs: '0.8125rem', sm: '0.875rem', md: '0.9375rem' },
                  lineHeight: 1.5,
                  fontWeight: 400,
                  color: theme.palette.text.secondary,
                }}
              >
                Provide {maxReferences} professional references who can verify your work experience.
              </Typography>
            </Box>
          </Box>
          <Chip
            label="Required"
            size="small"
            sx={{
              fontWeight: 600,
              fontSize: { xs: '0.6875rem', sm: '0.75rem' },
              height: { xs: 24, sm: 26 },
              bgcolor: alpha(theme.palette.error.main, 0.08),
              color: theme.palette.error.main,
              border: `1px solid ${alpha(theme.palette.error.main, 0.2)}`,
              flexShrink: 0,
              borderRadius: '8px',
            }}
          />
        </Box>
      </Box>

      {/* Form-wide Errors */}
      {(formErrors?.references || formErrors?.refLimit) && (
        <Fade in>
          <Alert 
            severity="error" 
            sx={{ 
              mb: { xs: 1, sm: 1.25 },
              borderRadius: 1.5,
              py: { xs: 0.75, sm: 1 },
              '& .MuiAlert-icon': {
                fontSize: { xs: '1.1rem', sm: '1.2rem' }
              }
            }}
          >
            <AlertTitle sx={{ fontWeight: 600, fontSize: { xs: '0.8rem', sm: '0.85rem' }, mb: 0.25 }}>
              {formErrors.refLimit ? 'Error' : 'References Required'}
            </AlertTitle>
            <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.75rem' }, lineHeight: 1.4 }}>
              {formErrors.refLimit || formErrors.references || 'Please complete all required reference fields'}
            </Typography>
          </Alert>
        </Fade>
      )}

      {/* References List - SaaS-Level Best Practice */}
      <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
        <Stack spacing={{ xs: 1.5, sm: 2 }}>
          {filledReferences.map((ref, index) => {
            const isExpanded = expandedReference === index;
            const status = getStatus(ref, index);
            const statusConfig = getStatusConfig(status);
            const refErrors = getReferenceErrors(index);
            const hasRefErrors = Object.keys(refErrors).length > 0;
            
            // Best Practice: First reference (index 0) should be expanded initially
            // Similar to work experience - ensures user sees required fields immediately
            const isFirstReference = index === 0;
            
            // Best Practice: Accordion behavior
            // - First reference always expanded on initial load (when expandedReference is null)
            // - After user interaction, use normal accordion state management
            // - This ensures user sees required fields immediately without extra clicks
            const shouldBeExpanded = (expandedReference === null && isFirstReference) || (expandedReference === index);
            
            return (
              <Fade in key={index} timeout={300 + index * 100}>
                <Card
                  elevation={0}
                  sx={{
                    border: `1px solid ${hasRefErrors ? theme.palette.error.main + '40' : alpha(statusConfig.color, 0.2)}`,
                    borderWidth: hasRefErrors ? '2px' : '1px',
                    borderRadius: 1.5,
                    bgcolor: 'background.paper',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    position: 'relative',
                    overflow: 'hidden',
                    '&:hover': {
                      borderColor: hasRefErrors 
                        ? theme.palette.error.main 
                        : alpha(statusConfig.color, 0.4),
                      transform: 'translateY(-1px)',
                      boxShadow: hasRefErrors
                        ? `0 4px 12px ${alpha(theme.palette.error.main, 0.2)}`
                        : '0 2px 8px rgba(0,0,0,0.08)',
                    },
                  }}
                >
                  {/* Error indicator bar */}
                  {hasRefErrors && (
                    <LinearProgress 
                      color="error" 
                      variant="determinate" 
                      value={100} 
                      sx={{ height: 3, position: 'absolute', top: 0, left: 0, right: 0 }}
                    />
                  )}
                {/* Card Header - Responsive Design */}
                <Box
                  sx={{
                    p: { xs: 1.5, sm: 2, md: 2.5 },
                    display: 'flex',
                    alignItems: 'center',
                    cursor: 'pointer',
                    borderRadius: 1.5,
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                  onClick={() => onToggleExpandReference(index)}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: { xs: 0.75, sm: 1 },
                      mb: 0.5,
                      flexWrap: 'wrap',
                    }}>
                      <Typography 
                        variant="subtitle2" 
                        sx={{ 
                          fontWeight: 600,
                          fontSize: { xs: '0.875rem', sm: '0.9375rem', md: '1rem' },
                        }} 
                        noWrap
                      >
                        {ref.name || `Reference ${index + 1}`}
                      </Typography>
                      {isFirstReference && (
                        <Chip
                          label="Required"
                          size="small"
                          color="error"
                          variant="outlined"
                          sx={{ 
                            fontSize: { xs: '0.65rem', sm: '0.7rem' },
                            height: { xs: 20, sm: 22 },
                            fontWeight: 600,
                          }}
                        />
                      )}
                      {hasRefErrors && (
                        <Chip
                          icon={<WarningIcon sx={{ fontSize: { xs: 12, sm: 14 } }} />}
                          label={`${Object.keys(refErrors).length} error${Object.keys(refErrors).length > 1 ? 's' : ''}`}
                          size="small"
                          color="error"
                          sx={{ 
                            fontSize: { xs: '0.65rem', sm: '0.7rem' },
                            height: { xs: 20, sm: 22 },
                            fontWeight: 600,
                          }}
                        />
                      )}
                      <Chip 
                        label={statusConfig.label}
                        size="small" 
                        color={statusConfig.chipColor}
                        variant="outlined"
                        sx={{ 
                          fontSize: { xs: '0.65rem', sm: '0.7rem' },
                          height: { xs: 20, sm: 22 },
                          fontWeight: 600,
                        }}
                      />
                    </Box>
                    
                    <Typography 
                      variant="body2" 
                      color="text.secondary" 
                      sx={{ 
                        fontSize: { xs: '0.75rem', sm: '0.8rem' },
                        lineHeight: 1.4,
                      }} 
                      noWrap
                    >
                      {ref.position && ref.company 
                        ? `${ref.position} at ${ref.company}`
                        : ref.position || ref.company || 'Click to add details'
                      }
                    </Typography>
                    
                    {ref.phone && (
                      <Typography 
                        variant="caption" 
                        color="text.secondary" 
                        sx={{ 
                          fontSize: { xs: '0.7rem', sm: '0.75rem' },
                          display: 'block',
                          mt: 0.25,
                        }}
                      >
                        {displayPhone(ref.phone, ref.phoneCountry)}
                      </Typography>
                    )}
                  </Box>
                  
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.5, sm: 0.75 }, flexShrink: 0 }}>
                    <IconButton 
                      size="small"
                      sx={{
                        width: { xs: 32, sm: 36 },
                        height: { xs: 32, sm: 36 },
                        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                        color: hasRefErrors ? theme.palette.error.main : statusConfig.color,
                        '&:hover': {
                          bgcolor: 'transparent',
                        },
                      }}
                      aria-label={shouldBeExpanded ? 'Collapse reference' : 'Expand reference'}
                    >
                      {shouldBeExpanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                    </IconButton>
                  </Box>
                </Box>
                
                {/* Expandable Content */}
                <Collapse 
                  in={shouldBeExpanded} 
                  timeout={(expandedReference === null && isFirstReference) ? 0 : 300}
                  appear={false}
                >
                  <Divider sx={{ borderColor: alpha(statusConfig.color, 0.1) }} />
                  <CardContent sx={{ 
                    p: { xs: 1.5, sm: 2, md: 2.5 },
                    pt: { xs: 1.5, sm: 2, md: 2.5 },
                    px: { xs: 1.5, sm: 2, md: 2.5 },
                    width: '100%',
                    maxWidth: '100%',
                    boxSizing: 'border-box',
                  }}>
                    {(() => {
                      const nameInvalid =
                        Boolean(formErrors?.[`ref${index}_name`])
                        || duplicateIndexSets.name.has(index)
                        || (Boolean(ref.name) && !isValidName(ref.name));
                      const nameError = duplicateIndexSets.name.has(index)
                        ? 'Duplicate name. Please provide two different references.'
                        : formErrors?.[`ref${index}_name`]
                          || (ref.name && !isValidName(ref.name) ? 'Enter a valid name (min 2 letters)' : undefined);
                      const positionError = formErrors?.[`ref${index}_position`] || undefined;
                      const companyError = formErrors?.[`ref${index}_company`] || undefined;
                      const emailInvalid =
                        Boolean(formErrors?.[`ref${index}_email`])
                        || duplicateIndexSets.email.has(index)
                        || (Boolean(ref.email) && !isValidEmail(ref.email));
                      const emailError = duplicateIndexSets.email.has(index)
                        ? 'Duplicate email. Each reference must use a different email.'
                        : formErrors?.[`ref${index}_email`]
                          || (ref.email && !isValidEmail(ref.email) ? 'Please provide a valid email address' : undefined);
                      const { country, national } = splitStoredPhone(ref.phone, ref.phoneCountry);
                      const phoneDuplicate = duplicateIndexSets.phone.has(index);
                      const phoneInvalid = Boolean(national.trim()) && !toE164(country, national);
                      const phoneError = phoneDuplicate
                        ? 'Each reference needs a different phone number.'
                        : formErrors?.[`ref${index}_phone`]
                          || (phoneInvalid ? phoneFieldError(country, national) : '');

                      return (
                        <div className="flex w-full min-w-0 flex-col gap-4">
                          <TextField
                            className="w-full min-w-0"
                            inputClassName={fieldChrome}
                            label="Full Name"
                            value={ref.name || ''}
                            onChange={(e) => onUpdateReference(index, 'name', e.target.value)}
                            placeholder="Enter full name"
                            id={`ref${index}_name`}
                            name={`ref${index}_name`}
                            error={nameError || (nameInvalid ? 'Required' : undefined)}
                            description={!nameError && !nameInvalid ? 'Required' : undefined}
                            required
                            aria-label={`Reference ${index + 1} Full Name`}
                          />
                          <TextField
                            className="w-full min-w-0"
                            inputClassName={fieldChrome}
                            label="Job Title"
                            value={ref.position || ''}
                            onChange={(e) => onUpdateReference(index, 'position', e.target.value)}
                            placeholder="e.g. Senior Manager"
                            id={`ref${index}_position`}
                            name={`ref${index}_position`}
                            error={positionError}
                            description={!positionError ? 'Required' : undefined}
                            required
                            aria-label={`Reference ${index + 1} Job Title`}
                          />
                          <TextField
                            className="w-full min-w-0"
                            inputClassName={fieldChrome}
                            label="Company"
                            value={ref.company || ''}
                            onChange={(e) => onUpdateReference(index, 'company', e.target.value)}
                            placeholder="Enter company name"
                            id={`ref${index}_company`}
                            name={`ref${index}_company`}
                            error={companyError}
                            description={!companyError ? 'Optional — where they work' : undefined}
                            aria-label={`Reference ${index + 1} Company`}
                          />
                          <PhoneNumberField
                            id={`ref${index}_phone`}
                            label="Phone"
                            country={country}
                            value={national}
                            required
                            className="w-full min-w-0"
                            controlClassName={fieldChrome}
                            error={phoneError}
                            onCountryChange={(iso) => onUpdateReference(index, { phoneCountry: iso, phone: national })}
                            onValueChange={(next) => onUpdateReference(index, { phone: next, phoneCountry: country })}
                          />
                          <TextField
                            className="w-full min-w-0"
                            inputClassName={fieldChrome}
                            label="Email Address"
                            type="email"
                            value={ref.email || ''}
                            onChange={(e) => onUpdateReference(index, 'email', e.target.value)}
                            placeholder="reference@company.com"
                            id={`ref${index}_email`}
                            name={`ref${index}_email`}
                            error={emailError || (emailInvalid ? 'Required' : undefined)}
                            description={
                              !emailError && !emailInvalid
                                ? 'Required — we will contact them at this email'
                                : undefined
                            }
                            required
                            aria-label={`Reference ${index + 1} Email Address`}
                          />
                        </div>
                      );
                    })()}
                    
                    {/* Actions - Responsive Layout */}
                    <Box sx={{ 
                      mt: { xs: 2, sm: 2.5 },
                      display: 'flex',
                      justifyContent: 'flex-end',
                      alignItems: { xs: 'flex-start', sm: 'center' },
                      flexWrap: 'wrap',
                      gap: { xs: 1.5, sm: 1 },
                      width: '100%',
                    }}>
                      {hasRefErrors && (
                        <Chip
                          icon={<WarningIcon sx={{ fontSize: { xs: 12, sm: 14 } }} />}
                          label={`${Object.keys(refErrors).length} error${Object.keys(refErrors).length > 1 ? 's' : ''} to fix`}
                          color="error"
                          size="small"
                          sx={{ 
                            fontSize: { xs: '0.65rem', sm: '0.7rem' },
                            fontWeight: 600,
                            height: { xs: 22, sm: 24 },
                          }}
                        />
                      )}
                        <Button
                          variant="outlined"
                          color="error"
                          size="small"
                          onClick={() => onRemoveReference(index)}
                          startIcon={<ClearIcon />}
                          fullWidth={isMobile}
                          sx={{ 
                            borderRadius: 1.5,
                            fontSize: { xs: '0.75rem', sm: '0.8rem' },
                            px: { xs: 2, sm: 2 },
                            py: { xs: 0.75, sm: 0.625 },
                            minHeight: { xs: '44px', sm: 'auto' },
                            width: { xs: '100%', sm: 'auto' },
                            textTransform: 'none',
                            fontWeight: 600,
                          }}
                        >
                          Clear
                        </Button>
                    </Box>
                  </CardContent>
                </Collapse>
              </Card>
              </Fade>
            );
          })}
        </Stack>
      </Box>

      {/* Completion Summary */}
      {allComplete && (
        <Box 
          sx={{ 
            mt: { xs: 2, sm: 2.5 },
            p: { xs: 1.5, sm: 2 },
            border: '1px solid var(--color-border-default)',
            borderRadius: 1.5,
            textAlign: 'center',
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="center">
            <VerifiedIcon sx={{ color: 'success.main', fontSize: { xs: '1.1rem', sm: '1.2rem' } }} />
            <Typography variant="body2" sx={{ fontWeight: 600, color: 'success.dark', fontSize: { xs: '0.875rem', sm: '0.9375rem' } }}>
              References Complete!
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: '0.7rem', sm: '0.75rem' } }}>
            Ready for verification within 24-48 hours
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default React.memo(WorkerOnboardingReferences);