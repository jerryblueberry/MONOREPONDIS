import PropTypes from 'prop-types'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Badge } from '../../../ui/badge/badge'
import { Button } from '../../../ui/button/button'

const formatWhen = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
}

const OverviewNotificationsCard = ({ notifications = {} }) => {
  const navigate = useNavigate()
  const unreadCount = Number(notifications.unreadCount || 0)
  const recent = Array.isArray(notifications.recent) ? notifications.recent : []

  return (
    <section aria-labelledby="overview-notifications-heading" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2
          id="overview-notifications-heading"
          className="min-w-0 text-body-md font-semibold text-fg-primary"
        >
          Notifications
        </h2>
        {unreadCount > 0 ? (
          <Badge size="lg" variant="error" fill="subtle" className="shrink-0 tabular-nums">
            {unreadCount > 99 ? '99+' : unreadCount} unread
          </Badge>
        ) : (
          <Badge size="lg" variant="gray" fill="subtle" className="shrink-0">
            Up to date
          </Badge>
        )}
      </div>

      {recent.length === 0 ? (
        <p className="mt-4 text-body-sm text-fg-secondary">
          No recent notifications.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border-default border-t border-border-default">
          {recent.slice(0, 3).map((item, index) => {
            const title = item.title || item.message || 'Notification'
            const when = formatWhen(item.createdAt || item.updatedAt)
            return (
              <li key={item._id || item.id || `${title}-${index}`} className="py-3">
                <p className="line-clamp-2 text-body-sm font-medium text-fg-primary">
                  {title}
                </p>
                {when ? (
                  <p className="mt-0.5 text-body-sm tabular-nums text-fg-secondary">{when}</p>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      <Button
        type="button"
        variant="link"
        size="md"
        className="mt-3 h-auto cursor-pointer px-0 py-0 text-fg-brand"
        trailingIcon={<ArrowRight aria-hidden="true" />}
        onClick={() => navigate('/notifications')}
      >
        Open notifications
      </Button>
    </section>
  )
}

OverviewNotificationsCard.propTypes = {
  notifications: PropTypes.shape({
    unreadCount: PropTypes.number,
    recent: PropTypes.array,
  }),
}

export default OverviewNotificationsCard
