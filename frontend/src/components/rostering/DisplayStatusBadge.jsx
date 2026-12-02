import { Badge } from '../ui/badge';
import { DISPLAY_STATUS_META, resolveDisplayStatus } from './displayStatus';

const DisplayStatusBadge = ({ shift, status }) => {
  const key = status || resolveDisplayStatus(shift);
  const meta = DISPLAY_STATUS_META[key] || DISPLAY_STATUS_META.OPEN;
  return (
    <Badge size="lg" variant={meta.variant} fill="subtle" className="shrink-0">
      <span className="sr-only">{meta.icon}</span>
      {meta.label}
    </Badge>
  );
};

export default DisplayStatusBadge;
