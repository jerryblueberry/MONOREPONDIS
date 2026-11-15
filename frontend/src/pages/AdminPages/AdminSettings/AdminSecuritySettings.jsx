import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'react-hot-toast';
import AdminSettingsShell from './AdminSettingsShell';
import { RecordCard } from '../../../components/admin/RecordCard';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import { SettingsToggle } from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import api from '../../../api/axios';
import { formatApiError } from '../../../utils/errorFormatter';

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'At least 8 characters')
      .regex(/[A-Z]/, 'Include an uppercase letter')
      .regex(/[a-z]/, 'Include a lowercase letter')
      .regex(/[0-9]/, 'Include a number')
      .regex(/[^A-Za-z0-9]/, 'Include a special character'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
    logoutOtherDevices: z.boolean().optional(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const AdminSecuritySettings = () => {
  const [saving, setSaving] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
      logoutOtherDevices: true,
    },
  });

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      await api.patch('/auth/update-password', {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
        logoutOtherDevices: Boolean(values.logoutOtherDevices),
      });
      toast.success('Password updated');
      reset({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
        logoutOtherDevices: true,
      });
    } catch (error) {
      toast.error(formatApiError(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminSettingsShell
      title="Security"
      description="Change the signed-in admin password. Account flags for other users stay on the user detail page."
    >
      <form onSubmit={handleSubmit(onSubmit)}>
        <RecordCard title="Change password">
          <p className="mb-4 text-body-sm text-fg-secondary">
            Strong password required. Changes are written to the account activity audit log.
          </p>
          <div className="flex flex-col gap-4">
            <TextField
              label="Current password"
              type="password"
              autoComplete="current-password"
              required
              error={errors.currentPassword?.message}
              {...register('currentPassword')}
            />
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              required
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />
            <TextField
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              required
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <SettingsToggle
              id="admin-logout-other"
              label="Sign out other devices"
              description="Ends other open admin sessions after this change."
              checked={Boolean(watch('logoutOtherDevices'))}
              disabled={saving}
              onChange={(value) => setValue('logoutOtherDevices', value)}
            />
            <div className="flex flex-wrap justify-end gap-2 border-t border-border-default pt-4">
              <Button
                type="button"
                variant="secondary"
                className="cursor-pointer"
                disabled={saving}
                onClick={() =>
                  reset({
                    currentPassword: '',
                    newPassword: '',
                    confirmPassword: '',
                    logoutOtherDevices: true,
                  })
                }
              >
                Clear
              </Button>
              <Button type="submit" className="cursor-pointer" disabled={saving}>
                {saving ? 'Updating…' : 'Update password'}
              </Button>
            </div>
          </div>
        </RecordCard>
      </form>
    </AdminSettingsShell>
  );
};

export default AdminSecuritySettings;
