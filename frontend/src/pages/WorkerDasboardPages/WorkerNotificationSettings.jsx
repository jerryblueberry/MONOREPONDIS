import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import WorkerNavbar from '../../components/Navbar/WorkerNavbar'
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar'
import {
  SettingsCard,
  SettingsToggle,
} from '../../components/ClientComponents/ClientSettings/SettingsPrimitives'
import { Button } from '../../components/ui/button/button'
import { TimeField } from '../../components/ui/fields/TimeField'
import {
  fetchWorkerNotificationPreferences,
  updateWorkerNotificationPreferences,
} from '../../api/workerSettings'

const EMAIL_GROUPS = [
  {
    id: 'work',
    title: 'Work & matching',
    items: [
      {
        key: 'jobAlerts',
        label: 'Job alerts',
        description: 'New open roles that match your profile.',
      },
      {
        key: 'applicationUpdates',
        label: 'Application updates',
        description: 'Shortlist, reject, and hire decisions on your applications.',
      },
      {
        key: 'matchingInvites',
        label: 'Matching invites',
        description: 'When a client invites you from the talent pool.',
      },
      {
        key: 'shiftOffers',
        label: 'Shift offers',
        description: 'When ops sends you a shift to accept or decline.',
      },
      {
        key: 'rosterUpdates',
        label: 'Roster updates',
        description: 'Approvals, cancellations, and changes to your confirmed shifts.',
      },
    ],
  },
  {
    id: 'compliance',
    title: 'Compliance',
    items: [
      {
        key: 'certificationExpiry',
        label: 'Certification expiry',
        description: 'Reminders before mandatory credentials expire.',
      },
      {
        key: 'documentVerification',
        label: 'Document verification',
        description: 'When admins verify or reject your documents.',
      },
    ],
  },
  {
    id: 'care',
    title: 'Care records',
    items: [
      {
        key: 'timesheetUpdates',
        label: 'Timesheet updates',
        description: 'Client or admin reviews of your timesheets.',
      },
      {
        key: 'progressNoteUpdates',
        label: 'Progress note updates',
        description: 'Shared note reviews and correction requests.',
      },
    ],
  },
  {
    id: 'product',
    title: 'Product',
    items: [
      {
        key: 'marketing',
        label: 'Product updates',
        description: 'Occasional product news from the platform.',
      },
    ],
  },
]

const PrefsSkeleton = () => (
  <div className="flex flex-col gap-5" aria-hidden="true">
    {[0, 1, 2].map((key) => (
      <div key={key} className="overflow-hidden rounded-md border border-border-default bg-bg-primary">
        <div className="border-b border-border-default px-4 py-4 sm:px-5">
          <div className="h-4 w-28 animate-pulse rounded-sm bg-bg-tertiary" />
          <div className="mt-2 h-3.5 w-56 max-w-full animate-pulse rounded-sm bg-bg-tertiary" />
        </div>
        <div className="space-y-0 divide-y divide-border-default px-4 sm:px-5">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-start justify-between gap-4 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-3.5 w-40 animate-pulse rounded-sm bg-bg-tertiary" />
                <div className="h-3.5 w-64 max-w-full animate-pulse rounded-sm bg-bg-tertiary" />
              </div>
              <div className="mt-0.5 h-7 w-12 shrink-0 animate-pulse rounded-full bg-bg-tertiary" />
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
)

const WorkerNotificationSettings = () => {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState(null)

  useEffect(() => {
    document.title = 'Alert preferences | Worker'
  }, [])

  const prefsQuery = useQuery({
    queryKey: ['worker-notification-prefs'],
    queryFn: fetchWorkerNotificationPreferences,
  })

  useEffect(() => {
    if (prefsQuery.data) setDraft(structuredClone(prefsQuery.data))
  }, [prefsQuery.data])

  const saveMutation = useMutation({
    mutationFn: updateWorkerNotificationPreferences,
    onSuccess: (data) => {
      toast.success('Preferences saved')
      queryClient.setQueryData(['worker-notification-prefs'], data)
      setDraft(structuredClone(data))
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not save preferences')
    },
  })

  const handleSave = () => {
    if (!draft) return
    saveMutation.mutate({
      email: draft.email,
      sms: draft.sms,
      inApp: draft.inApp,
      quietHours: draft.quietHours,
    })
  }

  const setEmail = (key, value) => {
    setDraft((prev) => ({ ...prev, email: { ...prev.email, [key]: value } }))
  }

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh max-h-dvh flex-col overflow-clip bg-bg-secondary pt-[84px] contain-paint min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-x-clip overflow-y-auto overscroll-contain px-4 pb-10 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          <div className="flex min-h-0 w-full flex-col gap-5">
            <header className="min-w-0 pt-6">
              <h1 className="text-display-xs font-semibold text-fg-primary">Alert preferences</h1>
              <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
                Choose how you hear about jobs, shifts, credentials, and care-record updates. Quiet
                hours pause non-urgent alerts.
              </p>
            </header>

            {prefsQuery.isLoading || !draft ? <PrefsSkeleton /> : null}

            {prefsQuery.isError ? (
              <div
                className="max-w-2xl rounded-sm border border-border-error bg-bg-error-subtle px-4 py-4 text-body-sm text-fg-error"
                role="alert"
              >
                <p>Notification preferences could not be loaded.</p>
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  className="mt-3 cursor-pointer"
                  onClick={() => prefsQuery.refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : null}

            {!prefsQuery.isLoading && !prefsQuery.isError && draft ? (
              <div className="flex w-full flex-col gap-5">
                <SettingsCard
                  title="In-app"
                  description="Bell notifications inside the worker portal."
                >
                  <SettingsToggle
                    id="worker-inapp"
                    label="Enable in-app notifications"
                    description="Show unread alerts in the navigation bar."
                    checked={Boolean(draft.inApp?.enabled)}
                    disabled={saveMutation.isPending}
                    onChange={(value) =>
                      setDraft((prev) => ({
                        ...prev,
                        inApp: { ...prev.inApp, enabled: value },
                      }))
                    }
                  />
                </SettingsCard>

                {EMAIL_GROUPS.map((group) => (
                  <SettingsCard
                    key={group.id}
                    title={group.title}
                    description={
                      group.id === 'work'
                        ? 'Jobs, applications, invites, and roster decisions by email.'
                        : group.id === 'compliance'
                          ? 'Credential and document alerts by email.'
                          : group.id === 'care'
                            ? 'Timesheet and progress-note reviews by email.'
                            : 'Optional product news by email.'
                    }
                  >
                    {group.items.map((item) => (
                      <SettingsToggle
                        key={item.key}
                        id={`worker-email-${item.key}`}
                        label={item.label}
                        description={item.description}
                        checked={Boolean(draft.email?.[item.key])}
                        disabled={saveMutation.isPending}
                        onChange={(value) => setEmail(item.key, value)}
                      />
                    ))}
                  </SettingsCard>
                ))}

                <SettingsCard
                  title="SMS"
                  description="Mobile alerts for urgent credential events."
                >
                  <SettingsToggle
                    id="worker-sms-urgent"
                    label="Urgent alerts"
                    description="Time-sensitive account or compliance messages."
                    checked={Boolean(draft.sms?.urgentAlerts)}
                    disabled={saveMutation.isPending}
                    onChange={(value) =>
                      setDraft((prev) => ({
                        ...prev,
                        sms: { ...prev.sms, urgentAlerts: value },
                      }))
                    }
                  />
                  <SettingsToggle
                    id="worker-sms-cert"
                    label="Certification expiry (SMS)"
                    description="Text reminders before mandatory credentials expire."
                    checked={Boolean(draft.sms?.certificationExpiry)}
                    disabled={saveMutation.isPending}
                    onChange={(value) =>
                      setDraft((prev) => ({
                        ...prev,
                        sms: { ...prev.sms, certificationExpiry: value },
                      }))
                    }
                  />
                </SettingsCard>

                <SettingsCard
                  title="Quiet hours"
                  description="Pause non-urgent in-app alerts overnight."
                  footer={
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        className="cursor-pointer"
                        loading={saveMutation.isPending}
                        onClick={handleSave}
                      >
                        Save preferences
                      </Button>
                    </div>
                  }
                >
                  <SettingsToggle
                    id="worker-quiet"
                    label="Enable quiet hours"
                    description="Routine alerts wait until the quiet window ends."
                    checked={Boolean(draft.quietHours?.enabled)}
                    disabled={saveMutation.isPending}
                    onChange={(value) =>
                      setDraft((prev) => ({
                        ...prev,
                        quietHours: { ...prev.quietHours, enabled: value },
                      }))
                    }
                  />
                  <div className="grid gap-4 py-4 sm:grid-cols-2">
                    <TimeField
                      id="worker-quiet-start"
                      label="Starts"
                      value={draft.quietHours?.start || '21:00'}
                      disabled={saveMutation.isPending || !draft.quietHours?.enabled}
                      onChange={(nextTime) =>
                        setDraft((prev) => ({
                          ...prev,
                          quietHours: { ...prev.quietHours, start: nextTime },
                        }))
                      }
                    />
                    <TimeField
                      id="worker-quiet-end"
                      label="Ends"
                      value={draft.quietHours?.end || '07:00'}
                      disabled={saveMutation.isPending || !draft.quietHours?.enabled}
                      onChange={(nextTime) =>
                        setDraft((prev) => ({
                          ...prev,
                          quietHours: { ...prev.quietHours, end: nextTime },
                        }))
                      }
                    />
                  </div>
                </SettingsCard>
              </div>
            ) : null}
          </div>
        </main>
      </div>
    </>
  )
}

export default WorkerNotificationSettings
