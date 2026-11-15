import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import ClientPage from '../../../components/ClientComponents/ClientPage';
import ClientBreadcrumb from '../../../components/ClientComponents/ClientBreadcrumb';
import { Button } from '../../../components/ui/button/button';
import { acceptTeamInviteToken } from '../../../api/clientProfile';
import { formatApiError } from '../../../utils/errorFormatter';

export default function AcceptTeamInvite() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState(token ? 'ready' : 'missing');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Accept team invite | Client';
  }, []);

  const onAccept = async () => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await acceptTeamInviteToken(token);
      toast.success(res.message || 'Invitation accepted');
      setStatus('done');
      if (res.data?.orgProfileId) {
        try {
          localStorage.setItem('actingOrgProfileId', String(res.data.orgProfileId));
        } catch {
          /* ignore */
        }
      }
      navigate('/client/team/members');
    } catch (error) {
      toast.error(formatApiError(error));
      setStatus('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ClientPage>
      <ClientBreadcrumb
        items={[
          { label: 'Dashboard', onClick: () => navigate('/client-dashboard') },
          { label: 'Team invite' },
        ]}
      />
      <header>
        <h1 className="text-display-xs font-semibold text-fg-primary">Accept team invitation</h1>
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
          Sign in with the email that received the invite, then confirm below.
        </p>
      </header>

      {status === 'missing' ? (
        <p className="text-body-sm text-fg-error" role="alert">
          This link is missing an invite token.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="primary"
            size="lg"
            className="cursor-pointer"
            loading={busy}
            disabled={status === 'done'}
            onClick={onAccept}
          >
            Accept invitation
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="cursor-pointer"
            onClick={() => navigate('/client-dashboard')}
          >
            Cancel
          </Button>
        </div>
      )}
    </ClientPage>
  );
}
