import React, { useState, useMemo, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import AdminPage from '../../../components/admin/AdminPage';
import ClientDetailView from './ClientDetailView';
import { FormDialog } from '../../../components/ui/dialog';
import { Button as UiButton } from '../../../components/ui/button/button';
import { TextField as UiTextField } from '../../../components/ui/fields/TextField';
import api from '../../../api/axios';
import {
  Stack,
  Chip,
  CircularProgress,
  Alert,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Fade,
  Typography,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
} from '@mui/icons-material';
import { useClientDetails, useUpdateClient, useDeleteClient } from '../../../hooks/useClients';
import { getClientDisplayName } from '../../../utils/clientDisplayName';
import { toast } from 'react-toastify';

// Status ENUMS from backend model
const CLIENT_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft', color: 'default' },
  { value: 'unverified', label: 'Unverified', color: 'warning' },
  { value: 'submitted', label: 'Submitted', color: 'info' },
  { value: 'verified', label: 'Verified', color: 'success' },
  { value: 'rejected', label: 'Rejected', color: 'error' },
  { value: 'active', label: 'Active', color: 'success' },
];

// Status label mapping
const getStatusLabel = (status) => {
  const statusOption = CLIENT_STATUS_OPTIONS.find(opt => opt.value === status);
  return statusOption?.label || status;
};

const ViewClientDetails = () => {
  const navigate = useNavigate();
  const { id } = useParams();

  // State
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editFormData, setEditFormData] = useState({});
  const [statusUpdateLoading, setStatusUpdateLoading] = useState(false);
  const [rejectDialog, setRejectDialog] = useState({ open: false, reason: '' });

  // Fetch client details with optimized caching
  const { data, isLoading, isError, error, refetch, isFetching } = useClientDetails(id, {
    populateUser: 'true',
  });

  // Mutations
  const queryClient = useQueryClient();
  const updateClientMutation = useUpdateClient();
  const deleteClientMutation = useDeleteClient();
  const verifyDocumentMutation = useMutation({
    mutationFn: ({ documentId, verified }) =>
      api.patch(`/admin/client/${id}/documents/${documentId}/verify`, { verified }),
    onSuccess: (_res, vars) => {
      toast.success(vars.verified ? 'Document verified' : 'Document unmarked');
      queryClient.invalidateQueries({ queryKey: ['client', id] });
      refetch();
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Could not update document verification');
    },
  });

  // Memoized client data
  const client = useMemo(() => data?.data, [data]);

  // Handlers with useCallback for optimization
  const handleBack = useCallback(() => {
    navigate('/admin/clients');
  }, [navigate]);

  const handleEdit = useCallback(() => {
    setEditFormData({
      status: client?.status || '',
      organizationName: client?.organizationName || '',
      ndisNumber: client?.ndisNumber || '',
    });
    setEditDialogOpen(true);
  }, [client]);

  const handleEditSubmit = useCallback(() => {
    updateClientMutation.mutate(
      { id, data: editFormData },
      {
        onSuccess: () => {
          setEditDialogOpen(false);
          toast.success('Client updated successfully');
        },
      }
    );
  }, [id, editFormData, updateClientMutation]);

  const handleDelete = useCallback(() => {
    setDeleteDialogOpen(true);
  }, []);

  const handleDeleteConfirm = useCallback(() => {
    deleteClientMutation.mutate(id, {
      onSuccess: () => {
        setDeleteDialogOpen(false);
        navigate('/admin/clients');
      },
    });
  }, [id, deleteClientMutation, navigate]);

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const applyStatusChange = useCallback((newStatus, rejectionReason) => {
    setStatusUpdateLoading(true);
    const data = { status: newStatus };
    if (newStatus === 'rejected') data.rejectionReason = rejectionReason;
    updateClientMutation.mutate(
      { id, data },
      {
        onSuccess: () => {
          setStatusUpdateLoading(false);
          setRejectDialog({ open: false, reason: '' });
          toast.success(`Status updated to ${getStatusLabel(newStatus)}`);
        },
        onError: (err) => {
          setStatusUpdateLoading(false);
          toast.error(err?.response?.data?.message || 'Status could not be updated');
        },
      }
    );
  }, [id, updateClientMutation]);

  const handleStatusChange = useCallback((newStatus) => {
    if (newStatus === client?.status) return;
    if (newStatus === 'rejected') {
      setRejectDialog({ open: true, reason: '' });
      return;
    }
    applyStatusChange(newStatus);
  }, [client?.status, applyStatusChange]);

  if (isLoading) {
    return (
      <AdminPage>
        <p className="text-body-sm text-fg-secondary">Loading client…</p>
      </AdminPage>
    );
  }

  if (isError) {
    return (
      <AdminPage>
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          {error?.response?.data?.message || 'This client profile could not be opened.'}
        </div>
        <button type="button" className="inline-flex h-10 cursor-pointer items-center rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary" onClick={handleBack}>
          Go back
        </button>
      </AdminPage>
    );
  }

    return (
    <>
      <AdminPage>
        <ClientDetailView
          client={client}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onRefresh={handleRefresh}
          onStatusChange={handleStatusChange}
          onVerifyDocument={(doc, verified) =>
            verifyDocumentMutation.mutate({ documentId: doc._id, verified })
          }
          verifyingDocumentId={verifyDocumentMutation.variables?.documentId}
          isFetching={isFetching}
          statusUpdateLoading={statusUpdateLoading}
        />
      </AdminPage>

      {/* Edit Dialog */}
      <Dialog 
        open={editDialogOpen} 
        onClose={() => !updateClientMutation.isPending && setEditDialogOpen(false)} 
        maxWidth="sm" 
        fullWidth
        TransitionComponent={Fade}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <EditIcon color="primary" />
          Edit Client Information
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ mt: 1 }}>
            <TextField
              label="Organization Name"
              value={editFormData.organizationName || ''}
              onChange={(e) => setEditFormData({ ...editFormData, organizationName: e.target.value })}
              fullWidth
              size="small"
              disabled={updateClientMutation.isPending}
            />
            <TextField
              label="NDIS Number"
              value={editFormData.ndisNumber || ''}
              onChange={(e) => setEditFormData({ ...editFormData, ndisNumber: e.target.value })}
              fullWidth
              size="small"
              disabled={updateClientMutation.isPending}
            />
            <FormControl fullWidth size="small" disabled={updateClientMutation.isPending}>
              <InputLabel>Status</InputLabel>
              <Select
                value={editFormData.status || ''}
                label="Status"
                onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value })}
              >
                {CLIENT_STATUS_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Chip
                        label={option.label}
                        color={option.color}
                        size="small"
                        sx={{ minWidth: 90 }}
                      />
                    </Stack>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button 
            onClick={() => setEditDialogOpen(false)} 
            disabled={updateClientMutation.isPending}
          >
            Cancel
          </Button>
          <Button 
            onClick={handleEditSubmit} 
            variant="contained" 
            disabled={updateClientMutation.isPending}
            startIcon={updateClientMutation.isPending ? <CircularProgress size={16} /> : <SaveIcon />}
          >
            {updateClientMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog 
        open={deleteDialogOpen} 
        onClose={() => !deleteClientMutation.isPending && setDeleteDialogOpen(false)} 
        maxWidth="xs" 
        fullWidth
        TransitionComponent={Fade}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'error.main' }}>
          <DeleteIcon />
          Confirm Delete
        </DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            This action will soft-delete the client profile and deactivate the associated user account.
          </Alert>
          <Typography>
            Are you sure you want to delete <strong>{getClientDisplayName(client)}</strong>?
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            The data will be marked as deleted but can be recovered by administrators if needed.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button 
            onClick={() => setDeleteDialogOpen(false)} 
            disabled={deleteClientMutation.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleDeleteConfirm}
            color="error"
            variant="contained"
            disabled={deleteClientMutation.isPending}
            startIcon={deleteClientMutation.isPending ? <CircularProgress size={16} /> : <DeleteIcon />}
          >
            {deleteClientMutation.isPending ? 'Deleting...' : 'Delete Client'}
          </Button>
        </DialogActions>
      </Dialog>

      <FormDialog
        open={rejectDialog.open}
        onOpenChange={(open) => {
          if (!open && !statusUpdateLoading) setRejectDialog({ open: false, reason: '' });
        }}
        title="Reject client profile"
        description="A rejection reason is required for compliance. The client will be notified."
        closeDisabled={statusUpdateLoading}
        footer={(
          <>
            <UiButton
              type="button"
              variant="secondary"
              className="cursor-pointer"
              disabled={statusUpdateLoading}
              onClick={() => setRejectDialog({ open: false, reason: '' })}
            >
              Cancel
            </UiButton>
            <UiButton
              type="button"
              className="cursor-pointer"
              disabled={statusUpdateLoading || rejectDialog.reason.trim().length < 3}
              onClick={() => applyStatusChange('rejected', rejectDialog.reason.trim())}
            >
              {statusUpdateLoading ? 'Rejecting…' : 'Reject profile'}
            </UiButton>
          </>
        )}
      >
        <UiTextField
          label="Rejection reason"
          required
          placeholder="Explain what the client must fix"
          value={rejectDialog.reason}
          onChange={(event) => setRejectDialog((prev) => ({ ...prev, reason: event.target.value }))}
          disabled={statusUpdateLoading}
        />
      </FormDialog>
    </>
  );
};

export default ViewClientDetails;
