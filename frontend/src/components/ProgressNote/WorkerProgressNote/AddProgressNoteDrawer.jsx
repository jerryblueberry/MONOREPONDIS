import { useEffect, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import dayjs from 'dayjs';
import { Check, X } from 'lucide-react';
import { FormDrawer, FormDialog } from '../../ui/dialog';
import { Button } from '../../ui/button/button';
import { Badge } from '../../ui/badge';
import { TextField } from '../../ui/fields';
import {
  SelectV2,
  SelectTriggerV2,
  SelectContentV2,
  SelectItem,
  SelectValue,
  SelectGroup,
  SelectLabel,
} from '../../ui/select/select';
import RichTextField, { plainTextLength } from '../../ui/rich-text/RichTextField';
import DocumentPreview from '../../workerForm/Modals/DocumentPreview';
import {
  useCreateProgressNote,
  useCreateProgressNoteTemplate,
  useDeactivateProgressNoteTemplate,
  useProgressNoteForm,
  useProgressNoteTemplates,
  useSubmitProgressNote,
  useUpdateProgressNote,
  useAddProgressNoteAttachment,
  useRemoveProgressNoteAttachment,
} from '../../../hooks/useProgressNotes';
import StructuredNoteSections from './StructuredNoteSections';
import NoteAttachmentsField from './NoteAttachmentsField';

const CATEGORY_OPTIONS = [
  { value: 'daily_activities', label: 'Daily activities' },
  { value: 'behavioral_observations', label: 'Behavioral observations' },
  { value: 'medical_notes', label: 'Medical notes' },
  { value: 'goals_progress', label: 'Goals progress' },
  { value: 'incidents', label: 'Incidents' },
  { value: 'medications', label: 'Medications' },
  { value: 'appointments', label: 'Appointments' },
  { value: 'other', label: 'Other' },
];

const PRIORITY_OPTIONS = ['low', 'medium', 'high', 'urgent'];
const CONFIDENTIALITY_OPTIONS = ['public', 'internal', 'restricted', 'confidential'];

const labelize = (value) =>
  String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const computeIsLate = (timesheet) => {
  if (!timesheet?.clockOut) return false;
  const clockOut = new Date(timesheet.clockOut);
  if (Number.isNaN(clockOut.getTime())) return false;
  return Date.now() - clockOut.getTime() > 24 * 60 * 60 * 1000;
};

const revisionFromResponse = (response) =>
  response?.data?.revision ?? response?.data?.data?.revision;

const getVersionConflict = (error) => {
  const body = error?.response?.data;
  const code = body?.code || body?.data?.code;
  if (code !== 'VERSION_CONFLICT' && error?.response?.status !== 409) return null;
  if (code && code !== 'VERSION_CONFLICT') return null;
  const serverNote = body?.serverNote || body?.data?.serverNote
    || (body?.data && typeof body.data === 'object' && body.data.title != null ? body.data : null);
  const serverRevision =
    serverNote?.revision ?? body?.data?.revision ?? body?.revision;
  return { serverNote, serverRevision };
};

const AddProgressNoteDrawer = ({
  open,
  onClose,
  selectedTimesheet,
  note = null,
  onSaved,
}) => {
  const isEdit = Boolean(note?._id);
  const { form, errors, updateForm, addArrayItem, removeArrayItem, validate, resetForm } =
    useProgressNoteForm();
  const [newTag, setNewTag] = useState('');
  const [banner, setBanner] = useState('');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState('');
  const [attachmentBusyId, setAttachmentBusyId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [draftNoteId, setDraftNoteId] = useState(note?._id || null);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [saveTemplateName, setSaveTemplateName] = useState('');
  const [removeTemplateTarget, setRemoveTemplateTarget] = useState(null);
  const [noteRevision, setNoteRevision] = useState(note?.revision || 1);
  const [versionConflictOpen, setVersionConflictOpen] = useState(false);
  const [versionConflict, setVersionConflict] = useState(null);
  const autosaveTimer = useRef(null);
  const skipAutosave = useRef(true);
  const attachmentsRef = useRef([]);

  const isLateEntry = useMemo(
    () => Boolean(note?.isLateEntry) || computeIsLate(selectedTimesheet),
    [note?.isLateEntry, selectedTimesheet],
  );

  const { data: templates = [] } = useProgressNoteTemplates({ enabled: open });
  const createTemplateMutation = useCreateProgressNoteTemplate({
    onSuccess: (response) => {
      const created = response?.data;
      if (created?._id) {
        updateForm('templateId', created._id);
      }
      setSaveTemplateOpen(false);
      setSaveTemplateName('');
    },
  });
  const deactivateTemplateMutation = useDeactivateProgressNoteTemplate({
    onSuccess: (_response, templateId) => {
      if (String(form.templateId) === String(templateId)) {
        updateForm('templateId', null);
      }
      setRemoveTemplateTarget(null);
    },
  });

  const { sharedTemplates, personalTemplates } = useMemo(() => {
    const shared = [];
    const personal = [];
    (templates || []).forEach((item) => {
      if ((item.scope || 'shared') === 'personal') personal.push(item);
      else shared.push(item);
    });
    return { sharedTemplates: shared, personalTemplates: personal };
  }, [templates]);

  const selectedTemplate = useMemo(
    () => templates.find((item) => String(item._id) === String(form.templateId)) || null,
    [templates, form.templateId],
  );

  const finish = () => {
    onSaved?.();
    onClose?.();
  };

  const createMutation = useCreateProgressNote({
    onSuccess: (response, variables) => {
      if (variables?.submit) {
        finish();
        return;
      }
      const createdId = response?.data?._id;
      if (createdId) {
        setDraftNoteId(createdId);
        setAutosaveStatus('Draft created');
      }
    },
  });
  const updateMutation = useUpdateProgressNote();
  const submitMutation = useSubmitProgressNote({ onSuccess: finish });
  // Attachment list is synced explicitly in handlers so replace can keep the
  // busy tile visible until the new file is attached.
  const addAttachmentMutation = useAddProgressNoteAttachment();
  const removeAttachmentMutation = useRemoveProgressNoteAttachment();

  const saving =
    createMutation.isPending
    || updateMutation.isPending
    || submitMutation.isPending
    || Boolean(attachmentBusyId)
    || addAttachmentMutation.isPending
    || removeAttachmentMutation.isPending;

  const activeNoteId = draftNoteId || note?._id || null;

  useEffect(() => {
    attachmentsRef.current = form.attachments || [];
  }, [form.attachments]);

  const attachmentPayload = (doc) => ({
    url: doc.url,
    filename: doc.filename || doc.originalName || doc.fileName,
    originalName: doc.originalName || doc.filename || doc.fileName,
    mimeType: doc.mimeType || doc.fileType || 'application/octet-stream',
    size: doc.size || 0,
    publicId: doc.publicId,
  });

  const flushPendingAttachments = async (noteId) => {
    const pending = (attachmentsRef.current || []).filter((item) => item?.url && !item._id);
    if (!pending.length) return;
    let lastResponse = null;
    for (const item of pending) {
      lastResponse = await addAttachmentMutation.mutateAsync({
        noteId,
        attachment: attachmentPayload(item),
        silent: true,
      });
    }
    if (lastResponse) syncAttachmentsFromResponse(lastResponse);
  };

  useEffect(() => {
    if (!open) return;
    setBanner('');
    setNewTag('');
    setAutosaveStatus('');
    setDraftNoteId(note?._id || null);
    setNoteRevision(note?.revision || 1);
    setVersionConflict(null);
    setVersionConflictOpen(false);
    skipAutosave.current = true;
    resetForm({
      title: note?.title || '',
      content: note?.content || '',
      clientName: note?.clientName || selectedTimesheet?.clientName || '',
      category: note?.category || 'daily_activities',
      priority: note?.priority || 'medium',
      confidentialityLevel: note?.confidentialityLevel || 'internal',
      tags: Array.isArray(note?.tags) ? note.tags : [],
      structuredData: note?.structuredData,
      customFields: note?.customFields || [],
      lateReason: note?.lateReason || '',
      templateId: note?.templateId || null,
      attachments: Array.isArray(note?.attachments) ? note.attachments : [],
    });
    const unlock = window.setTimeout(() => {
      skipAutosave.current = false;
    }, 800);
    return () => window.clearTimeout(unlock);
  }, [open, note, selectedTimesheet?.clientName, resetForm]);

  const description = useMemo(() => {
    if (!selectedTimesheet) return 'Capture care observations for this session.';
    const dateLabel = selectedTimesheet.clockIn
      ? dayjs(selectedTimesheet.clockIn).format('MMM D, YYYY')
      : 'session';
    return `For ${selectedTimesheet.clientName || 'client'} · ${dateLabel}`;
  }, [selectedTimesheet]);

  const buildPayload = () => ({
    title: form.title.trim(),
    content: form.content,
    category: form.category,
    priority: form.priority,
    confidentialityLevel: form.confidentialityLevel,
    tags: form.tags,
    clientName: form.clientName || selectedTimesheet?.clientName || undefined,
    timesheetId: selectedTimesheet?._id,
    structuredData: form.structuredData,
    lateReason: form.lateReason?.trim() || undefined,
    templateId: form.templateId || undefined,
    ...(activeNoteId ? { revision: noteRevision } : {}),
  });

  const applyServerNote = (serverNote) => {
    if (!serverNote) return;
    resetForm({
      title: serverNote.title || '',
      content: serverNote.content || '',
      clientName: serverNote.clientName || selectedTimesheet?.clientName || '',
      category: serverNote.category || 'daily_activities',
      priority: serverNote.priority || 'medium',
      confidentialityLevel: serverNote.confidentialityLevel || 'internal',
      tags: Array.isArray(serverNote.tags) ? serverNote.tags : [],
      structuredData: serverNote.structuredData,
      customFields: serverNote.customFields || [],
      lateReason: serverNote.lateReason || '',
      templateId: serverNote.templateId || null,
      attachments: Array.isArray(serverNote.attachments) ? serverNote.attachments : [],
    });
    if (serverNote.revision != null) setNoteRevision(serverNote.revision);
  };

  const handleVersionConflict = (error) => {
    const conflict = getVersionConflict(error);
    if (!conflict) return false;
    setVersionConflict(conflict);
    setVersionConflictOpen(true);
    setAutosaveStatus('Conflict — choose version');
    return true;
  };

  const handleKeepMine = async () => {
    if (!activeNoteId || !versionConflict) return;
    const baseRevision = versionConflict.serverRevision
      ?? versionConflict.serverNote?.revision
      ?? noteRevision;
    try {
      skipAutosave.current = true;
      const response = await updateMutation.mutateAsync({
        noteId: activeNoteId,
        updateData: { ...buildPayload(), revision: baseRevision },
        silent: true,
      });
      const nextRevision = revisionFromResponse(response);
      if (nextRevision != null) setNoteRevision(nextRevision);
      setVersionConflictOpen(false);
      setVersionConflict(null);
      setAutosaveStatus(`Saved ${dayjs().format('h:mm A')}`);
    } catch (error) {
      if (!handleVersionConflict(error)) setAutosaveStatus('Autosave failed');
    } finally {
      window.setTimeout(() => {
        skipAutosave.current = false;
      }, 400);
    }
  };

  const handleTakeTheirs = () => {
    applyServerNote(versionConflict?.serverNote);
    setVersionConflictOpen(false);
    setVersionConflict(null);
    setAutosaveStatus('Loaded server copy');
  };

  const assertValid = (forSubmit = false) => {
    if (!validate({ requireLateReason: forSubmit && isLateEntry })) {
      setBanner('Please fix the highlighted fields.');
      return false;
    }
    if (plainTextLength(form.content) > 5000) {
      setBanner('Content must be 5000 characters or fewer.');
      return false;
    }
    if (!selectedTimesheet?._id && !isEdit && !activeNoteId) {
      setBanner('A timesheet is required to create a progress note.');
      return false;
    }
    setBanner('');
    return true;
  };

  // Debounced autosave for existing drafts
  useEffect(() => {
    if (!open || !activeNoteId || skipAutosave.current) return undefined;
    if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);

    autosaveTimer.current = window.setTimeout(async () => {
      if (!assertValid(false)) return;
      try {
        setAutosaveStatus('Saving…');
        const response = await updateMutation.mutateAsync({
          noteId: activeNoteId,
          updateData: buildPayload(),
          silent: true,
        });
        const nextRevision = revisionFromResponse(response);
        if (nextRevision != null) setNoteRevision(nextRevision);
        setAutosaveStatus(`Saved ${dayjs().format('h:mm A')}`);
      } catch (error) {
        if (!handleVersionConflict(error)) setAutosaveStatus('Autosave failed');
      }
    }, 1600);

    return () => {
      if (autosaveTimer.current) window.clearTimeout(autosaveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberate debounce on form fields
  }, [
    open,
    activeNoteId,
    form.title,
    form.content,
    form.category,
    form.priority,
    form.confidentialityLevel,
    form.tags,
    form.structuredData,
    form.lateReason,
    form.templateId,
  ]);

  const handleSaveDraft = async () => {
    if (!assertValid(false)) return;
    const payload = buildPayload();

    if (activeNoteId) {
      try {
        const response = await updateMutation.mutateAsync({ noteId: activeNoteId, updateData: payload });
        const nextRevision = revisionFromResponse(response);
        if (nextRevision != null) setNoteRevision(nextRevision);
        await flushPendingAttachments(activeNoteId);
        finish();
      } catch (error) {
        handleVersionConflict(error);
      }
      return;
    }

    try {
      const response = await createMutation.mutateAsync({ ...payload, submit: false });
      const createdId = response?.data?._id;
      if (createdId) {
        setDraftNoteId(createdId);
        await flushPendingAttachments(createdId);
      }
      finish();
    } catch {
      /* toast handled by mutation */
    }
  };

  const handleConfirmSubmit = async () => {
    if (!assertValid(true)) {
      setConfirmSubmitOpen(false);
      return;
    }
    const payload = buildPayload();

    try {
      let noteId = activeNoteId;
      if (!noteId) {
        // Create as draft first so pending attachments can be attached before lock.
        const response = await createMutation.mutateAsync({
          ...payload,
          submit: false,
          silent: true,
        });
        noteId = response?.data?._id;
        if (!noteId) throw new Error('Could not create progress note');
        setDraftNoteId(noteId);
      } else {
        await updateMutation.mutateAsync({
          noteId,
          updateData: payload,
          silent: true,
        });
      }

      await flushPendingAttachments(noteId);
      submitMutation.mutate({
        noteId,
        lateReason: payload.lateReason,
      });
      setConfirmSubmitOpen(false);
    } catch {
      setConfirmSubmitOpen(false);
    }
  };

  const handleClose = () => {
    if (saving) return;
    onClose?.();
  };

  const addTag = () => {
    const trimmed = newTag.trim();
    if (!trimmed) return;
    if (trimmed.length > 50) {
      setBanner('Each tag must be 50 characters or fewer.');
      return;
    }
    if (form.tags.includes(trimmed)) {
      setNewTag('');
      return;
    }
    addArrayItem('tags', trimmed);
    setNewTag('');
  };

  const applyTemplate = (templateId) => {
    const template = templates.find((item) => String(item._id) === String(templateId));
    if (!template) {
      updateForm('templateId', null);
      return;
    }
    updateForm('templateId', template._id);
    updateForm('category', template.category || form.category);
    if (!form.title.trim() && template.definition?.titleHint) {
      const hint = String(template.definition.titleHint).replace(
        '{date}',
        selectedTimesheet?.clockIn
          ? dayjs(selectedTimesheet.clockIn).format('D MMM YYYY')
          : dayjs().format('D MMM YYYY'),
      );
      updateForm('title', hint);
    }
    if (plainTextLength(form.content) === 0 && template.definition?.contentHint) {
      updateForm('content', `<p>${String(template.definition.contentHint)}</p>`);
    }
    if (template.category === 'incidents') {
      updateForm('structuredData', {
        ...form.structuredData,
        incident: {
          ...(form.structuredData?.incident || {}),
          severity: form.structuredData?.incident?.severity || 'low',
          followUpRequired:
            typeof form.structuredData?.incident?.followUpRequired === 'boolean'
              ? form.structuredData.incident.followUpRequired
              : false,
        },
      });
    }
  };

  const openSaveAsTemplate = () => {
    setSaveTemplateName(form.title.trim().slice(0, 120) || 'My template');
    setSaveTemplateOpen(true);
  };

  const handleSaveAsTemplate = () => {
    const name = saveTemplateName.trim();
    if (!name) return;
    const plain = String(form.content || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const contentHint = plain
      ? (plain.length > 500 ? `${plain.slice(0, 497)}...` : plain)
      : undefined;
    createTemplateMutation.mutate({
      name,
      description: 'Saved from a progress note',
      category: form.category,
      scope: 'personal',
      definition: {
        titleHint: form.title.trim().slice(0, 200) || undefined,
        contentHint,
        sections: [],
      },
    });
  };

  const syncAttachmentsFromResponse = (response) => {
    const next = response?.data?.attachments;
    if (Array.isArray(next)) updateForm('attachments', next);
  };

  const matchAttachment = (item, key) =>
    String(item._id || item.clientKey || item.url) === String(key);

  const handleAttachmentUpload = async (uploaded) => {
    setBanner('');
    // Show the tile immediately (same pattern as certification documents).
    const pending = {
      ...uploaded,
      clientKey: uploaded.publicId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
    const nextLocal = [...(attachmentsRef.current || []), pending];
    attachmentsRef.current = nextLocal;
    updateForm('attachments', nextLocal);

    if (!activeNoteId) return;

    try {
      const response = await addAttachmentMutation.mutateAsync({
        noteId: activeNoteId,
        attachment: attachmentPayload(pending),
      });
      syncAttachmentsFromResponse(response);
    } catch (error) {
      setBanner(error?.response?.data?.message || error?.message || 'Could not save attachment');
      throw error;
    }
  };

  const handleAttachmentReplace = async (attachmentKey, uploaded) => {
    setBanner('');
    const current = attachmentsRef.current || [];
    const target = current.find((item) => matchAttachment(item, attachmentKey));
    if (!target) return;

    const busyKey = target._id || target.clientKey || target.url;
    setAttachmentBusyId(busyKey);

    const replacedLocal = {
      ...uploaded,
      clientKey: uploaded.publicId || target.clientKey || `local-${Date.now()}`,
    };

    try {
      if (!target._id || !activeNoteId) {
        const nextLocal = current.map((item) =>
          (matchAttachment(item, attachmentKey) ? replacedLocal : item));
        attachmentsRef.current = nextLocal;
        updateForm('attachments', nextLocal);
        return;
      }

      let removedResponse = null;
      removedResponse = await removeAttachmentMutation.mutateAsync({
        noteId: activeNoteId,
        attachmentId: target._id,
        silent: true,
      });
      const added = await addAttachmentMutation.mutateAsync({
        noteId: activeNoteId,
        attachment: attachmentPayload(replacedLocal),
        silent: true,
      });
      syncAttachmentsFromResponse(added);
      if (!added && removedResponse) syncAttachmentsFromResponse(removedResponse);
    } catch (error) {
      setBanner(error?.response?.data?.message || error?.message || 'Could not replace attachment');
      throw error;
    } finally {
      setAttachmentBusyId(null);
    }
  };

  const handleAttachmentRemove = async (doc) => {
    setBanner('');
    const key = doc?._id || doc?.clientKey || doc?.url;
    if (!key) return;

    if (!doc._id || !activeNoteId) {
      const nextLocal = (attachmentsRef.current || []).filter((item) => !matchAttachment(item, key));
      attachmentsRef.current = nextLocal;
      updateForm('attachments', nextLocal);
      return;
    }

    setAttachmentBusyId(doc._id);
    try {
      const response = await removeAttachmentMutation.mutateAsync({
        noteId: activeNoteId,
        attachmentId: doc._id,
      });
      syncAttachmentsFromResponse(response);
    } catch (error) {
      setBanner(error?.response?.data?.message || error?.message || 'Could not remove attachment');
    } finally {
      setAttachmentBusyId(null);
    }
  };

  const handleAttachmentPreview = (doc) => {
    setPreviewDoc({
      url: doc.url,
      fileName: doc.originalName || doc.filename || doc.fileName,
      fileType: doc.mimeType || doc.fileType,
    });
  };

  return (
    <>
      <FormDrawer
        open={open}
        onOpenChange={(next) => {
          if (!next) handleClose();
        }}
        title={isEdit || activeNoteId ? 'Edit progress note' : 'Add progress note'}
        description={description}
        onClose={handleClose}
        closeDisabled={saving}
        banner={
          banner ? (
            <p
              role="alert"
              className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6"
            >
              {banner}
            </p>
          ) : null
        }
        footer={(
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gray" size="lg">{labelize(form.category)}</Badge>
              <Badge variant="brand" size="lg">{labelize(form.priority)}</Badge>
              <Badge variant="gray" size="lg">{labelize(form.confidentialityLevel)}</Badge>
              {isLateEntry ? <Badge variant="warning" size="lg">Late entry</Badge> : null}
              {autosaveStatus ? (
                <span className="text-body-sm text-fg-secondary">{autosaveStatus}</span>
              ) : null}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={handleClose}
                disabled={saving}
                className="w-full cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                loading={createMutation.isPending || (updateMutation.isPending && !updateMutation.variables?.silent)}
                disabled={saving}
                onClick={handleSaveDraft}
                className="w-full cursor-pointer"
              >
                Save draft
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={submitMutation.isPending || (createMutation.isPending && createMutation.variables?.submit)}
                disabled={saving}
                leadingIcon={<Check aria-hidden="true" />}
                onClick={() => {
                  if (!assertValid(true)) return;
                  setConfirmSubmitOpen(true);
                }}
                className="w-full cursor-pointer"
              >
                Submit note
              </Button>
            </div>
          </>
        )}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <p className="text-body-sm font-medium text-fg-primary">Template</p>
            <p className="text-body-sm text-fg-secondary">
              Shared org templates plus any you saved for yourself.
            </p>
            <SelectV2
              value={form.templateId ? String(form.templateId) : 'none'}
              onValueChange={(value) => {
                if (value === 'none') {
                  updateForm('templateId', null);
                  return;
                }
                applyTemplate(value);
              }}
              disabled={saving}
            >
              <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                <SelectValue placeholder="Start from a template" />
              </SelectTriggerV2>
              <SelectContentV2>
                <SelectItem value="none">No template</SelectItem>
                {sharedTemplates.length > 0 ? (
                  <SelectGroup>
                    <SelectLabel>Shared</SelectLabel>
                    {sharedTemplates.map((template) => (
                      <SelectItem key={template._id} value={String(template._id)}>
                        {template.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ) : null}
                {personalTemplates.length > 0 ? (
                  <SelectGroup>
                    <SelectLabel>My templates</SelectLabel>
                    {personalTemplates.map((template) => (
                      <SelectItem key={template._id} value={String(template._id)}>
                        {template.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ) : null}
              </SelectContentV2>
            </SelectV2>
            {selectedTemplate?.description ? (
              <p className="text-body-sm text-fg-secondary">{selectedTemplate.description}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="cursor-pointer"
                disabled={saving || createTemplateMutation.isPending}
                onClick={openSaveAsTemplate}
              >
                Save as my template
              </Button>
              {selectedTemplate?.scope === 'personal' ? (
                <Button
                  type="button"
                  variant="tertiary"
                  size="md"
                  className="cursor-pointer"
                  disabled={saving || deactivateTemplateMutation.isPending}
                  onClick={() => setRemoveTemplateTarget(selectedTemplate)}
                >
                  Remove mine
                </Button>
              ) : null}
            </div>
          </div>

          <TextField
            label="Title"
            required
            value={form.title}
            onChange={(event) => updateForm('title', event.target.value)}
            error={errors.title}
            disabled={saving}
            maxLength={200}
            placeholder="e.g. Morning personal care support"
          />

          <div className="flex flex-col gap-2">
            <p className="text-body-sm font-medium text-fg-primary">
              Category
              <span className="text-fg-error" aria-hidden="true"> *</span>
            </p>
            <SelectV2
              value={form.category}
              onValueChange={(value) => updateForm('category', value)}
              disabled={saving}
            >
              <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                <SelectValue placeholder="Select category" />
              </SelectTriggerV2>
              <SelectContentV2>
                {CATEGORY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContentV2>
            </SelectV2>
            {errors.category ? (
              <p className="text-body-sm text-fg-error">{errors.category}</p>
            ) : null}
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <p className="text-body-sm font-medium text-fg-primary">Priority</p>
              <SelectV2
                value={form.priority}
                onValueChange={(value) => updateForm('priority', value)}
                disabled={saving}
              >
                <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                  <SelectValue placeholder="Select priority" />
                </SelectTriggerV2>
                <SelectContentV2>
                  {PRIORITY_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {labelize(option)}
                    </SelectItem>
                  ))}
                </SelectContentV2>
              </SelectV2>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-body-sm font-medium text-fg-primary">Confidentiality</p>
              <SelectV2
                value={form.confidentialityLevel}
                onValueChange={(value) => updateForm('confidentialityLevel', value)}
                disabled={saving}
              >
                <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                  <SelectValue placeholder="Select level" />
                </SelectTriggerV2>
                <SelectContentV2>
                  {CONFIDENTIALITY_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {labelize(option)}
                    </SelectItem>
                  ))}
                </SelectContentV2>
              </SelectV2>
            </div>
          </div>

          <StructuredNoteSections
            category={form.category}
            structuredData={form.structuredData}
            onChange={(next) => updateForm('structuredData', next)}
            errors={errors}
            disabled={saving}
          />

          {isLateEntry ? (
            <TextField
              label="Late entry reason"
              required
              value={form.lateReason || ''}
              onChange={(event) => updateForm('lateReason', event.target.value)}
              error={errors.lateReason}
              disabled={saving}
              maxLength={500}
              placeholder="Why is this note being recorded more than 24 hours after clock-out?"
            />
          ) : null}

          <RichTextField
            label="Content"
            value={form.content}
            onChange={(html) => updateForm('content', html)}
            placeholder="Describe what happened during the session…"
            maxLength={5000}
            disabled={saving}
            error={errors.content || ''}
            editorClassName="[&_.ql-editor]:min-h-48"
          />

          <NoteAttachmentsField
            attachments={form.attachments || []}
            disabled={saving && !attachmentBusyId}
            busyId={attachmentBusyId}
            onUpload={handleAttachmentUpload}
            onReplace={handleAttachmentReplace}
            onRemove={handleAttachmentRemove}
            onPreview={handleAttachmentPreview}
          />

          <div className="flex flex-col gap-3">
            <p className="text-body-sm font-medium text-fg-primary">Tags</p>
            {form.tags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {form.tags.map((tag, index) => (
                  <span
                    key={`${tag}-${index}`}
                    className="inline-flex items-center gap-1 rounded-sm border border-border-default bg-bg-secondary px-2 py-1 text-body-sm text-fg-primary"
                  >
                    {tag}
                    <button
                      type="button"
                      aria-label={`Remove ${tag}`}
                      className="inline-flex cursor-pointer text-fg-tertiary hover:text-fg-error"
                      onClick={() => removeArrayItem('tags', index)}
                      disabled={saving}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <TextField
                className="min-w-0 flex-1"
                label="Add tag"
                value={newTag}
                onChange={(event) => setNewTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addTag();
                  }
                }}
                disabled={saving}
                error={errors.tags}
                maxLength={50}
                placeholder="e.g. mobility"
              />
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={addTag}
                disabled={saving || !newTag.trim()}
                className="w-full cursor-pointer sm:w-auto"
              >
                Add tag
              </Button>
            </div>
          </div>
        </div>
      </FormDrawer>

      <FormDialog
        open={versionConflictOpen}
        onOpenChange={(next) => {
          if (!next) {
            setVersionConflictOpen(false);
          }
        }}
        title="Edit conflict"
        description="This note was updated elsewhere. Keep your draft or replace it with the server copy."
        footer={(
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              loading={updateMutation.isPending}
              onClick={handleKeepMine}
            >
              Keep mine
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              onClick={handleTakeTheirs}
            >
              Take theirs
            </Button>
          </div>
        )}
      />

      <FormDialog
        open={confirmSubmitOpen}
        onOpenChange={setConfirmSubmitOpen}
        title="Submit progress note?"
        description="Submitted notes are locked and cannot be edited. Corrections must be added as an addendum."
        footer={(
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={saving}
              onClick={() => setConfirmSubmitOpen(false)}
            >
              Keep editing
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={saving}
              leadingIcon={<Check aria-hidden="true" />}
              onClick={handleConfirmSubmit}
            >
              Submit & lock
            </Button>
          </div>
        )}
      />

      <FormDialog
        open={saveTemplateOpen}
        onOpenChange={(next) => {
          if (!next && !createTemplateMutation.isPending) {
            setSaveTemplateOpen(false);
            setSaveTemplateName('');
          }
        }}
        title="Save as my template"
        description="Creates a personal template only you can see in the picker."
        footer={(
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={createTemplateMutation.isPending}
              onClick={() => {
                setSaveTemplateOpen(false);
                setSaveTemplateName('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              className="w-full cursor-pointer"
              loading={createTemplateMutation.isPending}
              disabled={!saveTemplateName.trim()}
              onClick={handleSaveAsTemplate}
            >
              Save template
            </Button>
          </div>
        )}
      >
        <TextField
          label="Template name"
          required
          value={saveTemplateName}
          onChange={(event) => setSaveTemplateName(event.target.value)}
          maxLength={120}
          disabled={createTemplateMutation.isPending}
        />
      </FormDialog>

      <FormDialog
        open={Boolean(removeTemplateTarget)}
        onOpenChange={(next) => {
          if (!next) setRemoveTemplateTarget(null);
        }}
        title="Remove my template?"
        description="This personal template will be hidden from your picker. Shared templates are not affected."
        footer={(
          <div className="grid w-full grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full cursor-pointer"
              disabled={deactivateTemplateMutation.isPending}
              onClick={() => setRemoveTemplateTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              destructive
              className="w-full cursor-pointer"
              loading={deactivateTemplateMutation.isPending}
              onClick={() => deactivateTemplateMutation.mutate(removeTemplateTarget._id)}
            >
              Remove
            </Button>
          </div>
        )}
      />

      {previewDoc ? (
        <DocumentPreview
          document={previewDoc}
          onClose={() => setPreviewDoc(null)}
        />
      ) : null}
    </>
  );
};

AddProgressNoteDrawer.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  selectedTimesheet: PropTypes.object,
  note: PropTypes.object,
  onSaved: PropTypes.func,
};

export default AddProgressNoteDrawer;
