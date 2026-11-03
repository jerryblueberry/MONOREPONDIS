import PropTypes from 'prop-types';
import WorkExperienceEditDrawer from './WorkExperienceEditDrawer';
import ProfessionalReferencesEditDrawer from './ProfessionalReferencesEditDrawer';
import CVEditDrawer from './CVEditDrawer';

const DynamicEditDrawer = ({
  open,
  onClose,
  sectionType,
  initialData = null,
  focusIndex = null,
  onSaveSuccess = null,
}) => {
  if (sectionType === 'work-experience') {
    return (
      <WorkExperienceEditDrawer
        open={open}
        onClose={onClose}
        initialWorkHistory={Array.isArray(initialData) ? initialData : (initialData ? [initialData] : [])}
        focusIndex={focusIndex}
        onSaveSuccess={onSaveSuccess}
      />
    );
  }

  if (sectionType === 'professional-references') {
    return (
      <ProfessionalReferencesEditDrawer
        open={open}
        onClose={onClose}
        initialReferences={Array.isArray(initialData) ? initialData : (initialData ? [initialData] : [])}
        focusIndex={focusIndex}
        onSaveSuccess={onSaveSuccess}
      />
    );
  }

  if (sectionType === 'resume-cv') {
    return (
      <CVEditDrawer
        open={open}
        onClose={onClose}
        initialCV={typeof initialData === 'string' ? initialData : (initialData?.url || null)}
        onSaveSuccess={onSaveSuccess}
      />
    );
  }

  return null;
};

DynamicEditDrawer.propTypes = {
  open: PropTypes.bool,
  onClose: PropTypes.func,
  sectionType: PropTypes.string,
  initialData: PropTypes.any,
  focusIndex: PropTypes.number,
  onSaveSuccess: PropTypes.func,
};

export default DynamicEditDrawer;
