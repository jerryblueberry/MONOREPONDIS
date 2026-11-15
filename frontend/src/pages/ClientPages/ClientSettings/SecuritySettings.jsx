import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'react-hot-toast';
import ClientSettingsShell from '../../../components/ClientComponents/ClientSettings/ClientSettingsShell';
import {
  SettingsCard,
  SettingsToggle,
} from '../../../components/ClientComponents/ClientSettings/SettingsPrimitives';
import { Button } from '../../../components/ui/button/button';
import { TextField } from '../../../components/ui/fields/TextField';
import { updatePassword } from '../../../api/clientProfile';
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

const SecuritySettings = () => {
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
      await updatePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
        logoutOtherDevices: Boolean(values.logoutOtherDevices),
      });
      toast.success('Password updated', { id: 'password-update-success' });
      reset({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
        logoutOtherDevices: true,
      });
    } catch (error) {
      toast.error(formatApiError(error), { id: 'password-update-error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ClientSettingsShell
      title="Security"
      description="Change your password and sign out other devices. Password changes are logged for admin review."
    >
      <form onSubmit={handleSubmit(onSubmit)}>
        <SettingsCard
          title="Change password"
          description="Use a strong password with upper and lower case letters, a number, and a special character."
          footer={
            <div className="flex flex-wrap justify-end gap-2">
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
          }
        >
          <div className="flex flex-col gap-4 py-4">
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
          </div>
          <SettingsToggle
            id="logout-other-devices"
            label="Sign out other devices"
            description="Ends other open sessions after this password change."
            checked={Boolean(watch('logoutOtherDevices'))}
            disabled={saving}
            onChange={(value) => setValue('logoutOtherDevices', value)}
          />
        </SettingsCard>
      </form>
    </ClientSettingsShell>
  );
};

export default SecuritySettings;
