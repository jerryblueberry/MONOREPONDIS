import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import {
  Briefcase,
  CalendarRange,
  ClipboardList,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '../../../ui/button/button'
import { Badge } from '../../../ui/badge/badge'

const LINKS = [
  {
    id: 'jobs',
    label: 'Available jobs',
    path: '/available-jobs',
    Icon: Briefcase,
  },
  {
    id: 'offers',
    label: 'Shift offers',
    path: '/worker/shift-offers',
    Icon: ClipboardList,
  },
  {
    id: 'roster',
    label: 'My roster',
    path: '/worker/roster',
    Icon: CalendarRange,
  },
  // Direct client↔worker chat is off for now — no Messages shortcut
  {
    id: 'certs',
    label: 'Certifications',
    path: '/my-certifications',
    Icon: ShieldCheck,
  },
]

const OverviewQuickLinks = ({ unreadMessages = 0, pendingCerts = 0 }) => {
  const navigate = useNavigate()

  return (
    <nav aria-label="Shortcuts" className="min-w-0">
      <ul className="flex flex-wrap gap-2">
        {LINKS.map(({ id, label, path, Icon }) => {
          const badgeCount = id === 'certs' ? pendingCerts : 0

          return (
            <li key={id}>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="cursor-pointer"
                leadingIcon={<Icon aria-hidden="true" />}
                onClick={() => navigate(path)}
                aria-label={
                  badgeCount > 0
                    ? `${label}, ${badgeCount} pending`
                    : label
                }
              >
                <span className="inline-flex items-center gap-2">
                  {label}
                  {badgeCount > 0 ? (
                    <Badge size="lg" variant="warning" fill="subtle" className="tabular-nums">
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </Badge>
                  ) : null}
                </span>
              </Button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

OverviewQuickLinks.propTypes = {
  unreadMessages: PropTypes.number,
  pendingCerts: PropTypes.number,
}

export default OverviewQuickLinks
