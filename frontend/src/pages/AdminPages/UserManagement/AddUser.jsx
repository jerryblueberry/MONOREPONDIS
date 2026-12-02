import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { ChevronDown } from 'lucide-react'
import AdminPage from '../../../components/admin/AdminPage'
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb'
import { DetailHeader, filterSelectClass } from '../../../components/admin/RecordCard'
import { Button } from '../../../components/ui/button/button'
import { Input } from '../../../components/ui/input/input'
import { PasswordField } from '../../../components/ui/fields/PasswordField'
import { PhoneField, toE164 } from '../../../components/ui/fields/PhoneField'
import api from '../../../api/axios'

const errorMessage = (error) =>
  error?.response?.data?.message
  || error?.response?.data?.error?.message
  || 'The account could not be created.'

const Field = ({ id, label, required = false, children, hint }) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={id} className="text-body-sm font-medium text-fg-secondary">
      {label}
      {required ? (
        <span className="text-fg-error" aria-hidden="true"> *</span>
      ) : null}
    </label>
    {children}
    {hint ? <p className="text-body-sm text-fg-tertiary">{hint}</p> : null}
  </div>
)

/**
 * Admin create-account form — Paubha field chrome + optional verification email.
 */
const AddUser = () => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    country: 'AU',
    password: '',
    confirmPassword: '',
    role: '',
    isVerified: false,
  })
  const [formError, setFormError] = useState('')
  const [phoneError, setPhoneError] = useState('')

  useEffect(() => {
    document.title = 'Add user | Admin'
  }, [])

  const rolesQuery = useQuery({
    queryKey: ['admin-users', 'role-options'],
    queryFn: async () => {
      const response = await api.get('/admin/users', { params: { limit: 1 } })
      return response.data?.filters?.roles || []
    },
  })

  const roles = rolesQuery.data || []

  const setField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }))
    setFormError('')
  }

  const mutation = useMutation({
    mutationFn: async (body) => {
      const response = await api.post('/admin/users', body)
      return response.data
    },
    onSuccess: (payload) => {
      const account = payload?.data
      const verification = payload?.meta?.verificationEmail
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })

      if (verification?.status === 'sent') {
        toast.success('Account created. Verification email sent.')
      } else if (verification?.status === 'failed') {
        toast.error(
          'Account created, but the verification email could not be sent. Ask them to use Resend verification, or mark the account verified.',
          { duration: 6000 },
        )
      } else if (form.isVerified) {
        toast.success('Account created and marked verified.')
      } else {
        toast.success('Account created.')
      }

      if (account?.id) {
        navigate(`/admin/users/${account.id}`)
      } else {
        navigate('/admin/users')
      }
    },
    onError: (error) => {
      toast.error(errorMessage(error))
    },
  })

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setFormError('Enter a first name and a last name.')
      return
    }
    if (!form.email.trim()) {
      setFormError('Enter an email address.')
      return
    }
    if (!form.role) {
      setFormError('Choose a role.')
      return
    }
    if (form.password !== form.confirmPassword) {
      setFormError('The passwords do not match.')
      return
    }
    const phone = toE164(form.country, form.phone)
    if (phone === null) {
      setPhoneError('Enter a valid phone number for the selected country.')
      return
    }
    setPhoneError('')
    mutation.mutate({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      ...(phone ? { phone } : {}),
      password: form.password,
      role: form.role,
      isVerified: form.isVerified,
    })
  }

  const failed = formError || (mutation.isError ? errorMessage(mutation.error) : '')

  return (
    <AdminPage>
      <AdminBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
          { label: 'All users', onClick: () => navigate('/admin/users') },
          { label: 'Add user' },
        ]}
      />
      <DetailHeader
        title="Add user"
        description="Create an account and assign a role. Unless you mark it verified, we email a link so they can confirm the address before signing in."
      />

      <form
        onSubmit={handleSubmit}
        className="rounded-sm border border-border-default bg-bg-elevated p-5"
        noValidate
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="add-user-first-name" label="First name" required>
            <Input
              id="add-user-first-name"
              size="md"
              value={form.firstName}
              onChange={(event) => setField('firstName', event.target.value)}
              autoComplete="given-name"
              required
            />
          </Field>
          <Field id="add-user-last-name" label="Last name" required>
            <Input
              id="add-user-last-name"
              size="md"
              value={form.lastName}
              onChange={(event) => setField('lastName', event.target.value)}
              autoComplete="family-name"
              required
            />
          </Field>
          <Field id="add-user-email" label="Email" required>
            <Input
              id="add-user-email"
              type="email"
              size="md"
              value={form.email}
              onChange={(event) => setField('email', event.target.value)}
              autoComplete="off"
              required
            />
          </Field>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline gap-2">
              <label htmlFor="add-user-phone" className="text-body-sm font-medium text-fg-secondary">
                Phone
              </label>
              <span className="text-body-sm text-fg-tertiary">(Optional)</span>
            </div>
            <PhoneField
              id="add-user-phone"
              size="md"
              country={form.country}
              value={form.phone}
              onCountryChange={(country) => {
                setField('country', country)
                setPhoneError('')
              }}
              onValueChange={(value) => {
                setField('phone', value)
                setPhoneError('')
              }}
              error={Boolean(phoneError)}
              required={false}
            />
            {phoneError ? (
              <p className="text-body-sm text-fg-error" role="alert">{phoneError}</p>
            ) : null}
          </div>
          <PasswordField
            id="add-user-password"
            label="Password"
            required
            size="md"
            showLeadingIcon={false}
            description="At least 8 characters, with an uppercase letter, a lowercase letter, a number, and one of @ $ ! % * ? &."
            value={form.password}
            onChange={(event) => setField('password', event.target.value)}
            autoComplete="new-password"
            placeholder="Create a password"
          />
          <PasswordField
            id="add-user-confirm"
            label="Confirm password"
            required
            size="md"
            showLeadingIcon={false}
            value={form.confirmPassword}
            onChange={(event) => setField('confirmPassword', event.target.value)}
            autoComplete="new-password"
            placeholder="Repeat password"
          />
          <Field id="add-user-role" label="Role" required>
            <div className="relative">
              <select
                id="add-user-role"
                className={filterSelectClass}
                value={form.role}
                onChange={(event) => setField('role', event.target.value)}
                disabled={rolesQuery.isLoading}
                required
              >
                <option value="">
                  {rolesQuery.isLoading ? 'Loading roles' : 'Select a role'}
                </option>
                {roles.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-tertiary"
                aria-hidden="true"
              />
            </div>
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-body-sm font-medium text-fg-secondary">Email verification</span>
            <label
              htmlFor="add-user-verified"
              className="flex min-h-10 cursor-pointer items-start gap-3 rounded-sm border border-border-default bg-bg-secondary px-3 py-2.5"
            >
              <input
                id="add-user-verified"
                type="checkbox"
                checked={form.isVerified}
                onChange={(event) => setField('isVerified', event.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-fg-brand"
              />
              <span className="text-body-sm text-fg-secondary">
                Mark verified now (skip email). Leave unchecked to send a verification link to this address.
              </span>
            </label>
          </div>
        </div>

        {rolesQuery.isError ? (
          <p className="mt-4 text-body-sm text-fg-error" role="alert">
            The roles could not be loaded. Refresh the page and try again.
          </p>
        ) : null}
        {failed ? (
          <p className="mt-4 text-body-sm text-fg-error" role="alert">{failed}</p>
        ) : null}

        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="cursor-pointer"
            onClick={() => navigate('/admin/users')}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            className="cursor-pointer"
            loading={mutation.isPending}
            disabled={mutation.isPending || rolesQuery.isLoading}
          >
            {mutation.isPending ? 'Creating…' : 'Create account'}
          </Button>
        </div>
      </form>
    </AdminPage>
  )
}

export default AddUser
