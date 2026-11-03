import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  AlignLeft,
  ChevronDown,
  ChevronUp,
  Circle,
  CircleCheck,
  Home,
  Pencil,
  Plus,
  Star,
  Trash2,
  Type
} from 'lucide-react';
import AdminPage from '../../../components/admin/AdminPage';
import { actionClass, selectClass } from '../../../components/admin/RecordCard';
import { Badge } from '../../../components/ui/badge';
import EditorCreateQuestionnaire from '../../../components/AdminQuestionnaire/EditorCreateQuestionnaire';
import api from '../../../api/axios';

const QUESTION_TYPES = [
  { value: 'text', label: 'Short text', icon: Type },
  { value: 'textarea', label: 'Long text', icon: AlignLeft },
  { value: 'yesno', label: 'Yes/No', icon: CircleCheck },
  { value: 'single_choice', label: 'Single choice', icon: Circle },
  { value: 'rating', label: 'Rating', icon: Star }
];

const EMPTY_QUESTION = {
  text: '',
  type: 'text',
  required: false,
  placeholder: '',
  helpText: '',
  options: [],
  ratingConfig: { min: 1, max: 5, labels: { min: 'Poor', max: 'Excellent' } }
};

const EMPTY_META = {
  name: '',
  description: '',
  version: '1.0.0',
  category: 'reference_check'
};

const fieldClass =
  'h-10 w-full rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const areaClass =
  'min-h-20 w-full rounded-sm border border-border-default bg-bg-elevated px-3 py-2 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const typeOf = (type) => QUESTION_TYPES.find((item) => item.value === type) || QUESTION_TYPES[0];

const categoryLabel = (value) => String(value || 'reference_check').replace(/_/g, ' ');

const ReferenceQuestion = () => {
  const navigate = useNavigate();
  const [questionnaire, setQuestionnaire] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [formMeta, setFormMeta] = useState(EMPTY_META);
  const [formQuestions, setFormQuestions] = useState([]);
  const [questionDraft, setQuestionDraft] = useState(EMPTY_QUESTION);
  const [editingIndex, setEditingIndex] = useState(null);
  const [showQDialog, setShowQDialog] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [expandedQuestions, setExpandedQuestions] = useState({});

  const fetchQuestionnaire = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/references/questionnaires/all');
      const list = res.data?.questionnaires;
      setQuestionnaire(Array.isArray(list) && list.length > 0 ? list[0] : null);
    } catch (err) {
      setLoadError(err.response?.data?.message || 'The questionnaire could not be loaded. Try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Questionnaire | Admin';
    fetchQuestionnaire();
  }, [fetchQuestionnaire]);

  const openEdit = () => {
    if (questionnaire) {
      setFormMeta({
        name: questionnaire.name,
        description: questionnaire.description,
        version: questionnaire.version,
        category: questionnaire.category
      });
      setFormQuestions(questionnaire.questions || []);
    } else {
      setFormMeta(EMPTY_META);
      setFormQuestions([]);
    }
    setEditing(true);
    setShowPreview(false);
    setError('');
  };

  const openQDialog = (question = EMPTY_QUESTION, index = null) => {
    setQuestionDraft({
      ...EMPTY_QUESTION,
      ...question,
      options: question.options || [],
      ratingConfig: question.ratingConfig || EMPTY_QUESTION.ratingConfig
    });
    setEditingIndex(index);
    setShowQDialog(true);
  };

  const closeQDialog = () => {
    setShowQDialog(false);
    setQuestionDraft(EMPTY_QUESTION);
    setEditingIndex(null);
  };

  const handleDraftChange = (field, value) => {
    setQuestionDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleOptionChange = (index, field, value) => {
    setQuestionDraft((prev) => ({
      ...prev,
      options: prev.options.map((option, i) => (i === index ? { ...option, [field]: value } : option))
    }));
  };

  const addOption = () => {
    setQuestionDraft((prev) => ({
      ...prev,
      options: [...(prev.options || []), { value: '', label: '' }]
    }));
  };

  const removeOption = (index) => {
    setQuestionDraft((prev) => ({
      ...prev,
      options: prev.options.filter((_, i) => i !== index)
    }));
  };

  const saveQuestion = () => {
    if (!questionDraft.text.trim()) {
      toast.error('Question text is required');
      return;
    }
    if (editingIndex !== null) {
      setFormQuestions((prev) => prev.map((question, i) => (
        i === editingIndex ? { ...questionDraft, order: i + 1 } : question
      )));
    } else {
      setFormQuestions((prev) => [...prev, { ...questionDraft, order: prev.length + 1 }]);
    }
    closeQDialog();
  };

  const deleteQuestion = (index) => {
    setFormQuestions((prev) => prev.filter((_, i) => i !== index).map((question, i) => ({ ...question, order: i + 1 })));
  };

  const moveQuestion = (index, direction) => {
    const next = [...formQuestions];
    const swap = direction === 'up' ? index - 1 : index + 1;
    if (swap < 0 || swap >= next.length) return;
    [next[index], next[swap]] = [next[swap], next[index]];
    setFormQuestions(next.map((question, i) => ({ ...question, order: i + 1 })));
  };

  const handleSave = async () => {
    if (!formMeta.name.trim()) {
      setError('Questionnaire name is required');
      return;
    }
    if (formQuestions.length === 0) {
      setError('At least one question is required');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = { ...formMeta, questions: formQuestions };
      if (questionnaire) {
        await api.put(`/references/questionnaires/${questionnaire._id}`, payload);
      } else {
        await api.post('/references/questionnaires', payload);
      }
      toast.success('Questionnaire saved');
      setEditing(false);
      fetchQuestionnaire();
    } catch (err) {
      setError(err.response?.data?.message || 'The questionnaire could not be saved. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPage>
      <nav aria-label="breadcrumb">
        <ol className="flex flex-wrap items-center gap-2 text-body-sm text-fg-secondary">
          <li>
            <button
              type="button"
              onClick={() => navigate('/admin-dashboard')}
              className="inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Dashboard
            </button>
          </li>
          <li aria-hidden="true" className="text-fg-tertiary">/</li>
          <li className="font-medium text-fg-primary">Questionnaire</li>
        </ol>
      </nav>

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-display-xs font-semibold text-fg-primary">Questionnaire</h1>
          <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">
            The questions sent with a reference check.
          </p>
        </div>
        {!loading && !loadError ? (
          <button type="button" onClick={openEdit} className={`${actionClass} cursor-pointer gap-2`}>
            {questionnaire ? <Pencil className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {questionnaire ? 'Edit questionnaire' : 'Create questionnaire'}
          </button>
        ) : null}
      </header>

      {loading ? (
        <div className="grid gap-4">
          <div className="h-24 animate-pulse rounded-sm bg-bg-tertiary" />
          <div className="h-16 animate-pulse rounded-sm bg-bg-tertiary" />
          <div className="h-16 animate-pulse rounded-sm bg-bg-tertiary" />
        </div>
      ) : null}

      {loadError ? (
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          <p className="font-medium">Questionnaire could not be loaded</p>
          <p className="mt-1 text-body-sm">{loadError}</p>
          <button
            type="button"
            onClick={fetchQuestionnaire}
            className="mt-3 h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
          >
            Try again
          </button>
        </div>
      ) : null}

      {!loading && !loadError && questionnaire ? (
        <section className="grid gap-4">
          <article className="rounded-sm border border-border-default bg-bg-elevated p-5">
            <h2 className="text-body-md font-medium text-fg-primary">{questionnaire.name}</h2>
            {questionnaire.description ? (
              <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">{questionnaire.description}</p>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge variant="gray" size="lg">Version {questionnaire.version || '1.0.0'}</Badge>
              <Badge variant="gray" size="lg" className="capitalize">{categoryLabel(questionnaire.category)}</Badge>
              <Badge variant="brand" size="lg">
                <span className="tabular-nums">{questionnaire.questions?.length || 0}</span> questions
              </Badge>
            </div>
          </article>

          <ol className="grid gap-3">
            {(questionnaire.questions || []).map((question, index) => {
              const type = typeOf(question.type);
              const open = !!expandedQuestions[index];
              const Icon = type.icon;
              return (
                <li key={question._id || index} className="rounded-sm border border-border-default bg-bg-elevated p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-body-md font-medium text-fg-primary">
                        <span className="tabular-nums">{index + 1}.</span> {question.text}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Badge variant="gray" size="lg">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                          {type.label}
                        </Badge>
                        {question.required ? <Badge variant="error" size="lg">Required</Badge> : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-label={open ? 'Hide question details' : 'Show question details'}
                      onClick={() => setExpandedQuestions((prev) => ({ ...prev, [index]: !prev[index] }))}
                      className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                    >
                      {open ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                  {open ? (
                    <div className="mt-4 border-t border-border-default pt-4">
                      {question.helpText ? (
                        <p className="mb-3 text-body-sm text-fg-secondary">{question.helpText}</p>
                      ) : null}
                      <QuestionPreview question={question} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {!loading && !loadError && !questionnaire ? (
        <article className="rounded-sm border border-border-default bg-bg-elevated px-5 py-10 text-center">
          <h2 className="text-body-md font-medium text-fg-primary">No questionnaire yet</h2>
          <p className="mx-auto mt-2 max-w-2xl text-body-sm text-fg-secondary">
            Create the reference questionnaire before checks can be sent.
          </p>
          <button type="button" onClick={openEdit} className="mt-4 h-10 cursor-pointer rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]">
            Create questionnaire
          </button>
        </article>
      ) : null}

      <EditorCreateQuestionnaire
        open={editing}
        onClose={() => setEditing(false)}
        onSave={handleSave}
        isEditing={Boolean(questionnaire)}
        formMeta={formMeta}
        setFormMeta={setFormMeta}
        formQuestions={formQuestions}
        openQDialog={openQDialog}
        editQuestion={(index) => openQDialog(formQuestions[index], index)}
        deleteQuestion={deleteQuestion}
        moveQuestion={moveQuestion}
        showPreview={showPreview}
        setShowPreview={setShowPreview}
        saving={saving}
        error={error}
        typeOf={typeOf}
      />

      {showQDialog ? (
        <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-bg-overlay p-4 sm:items-center">
          <div role="dialog" aria-modal="true" aria-labelledby="question-dialog-title" className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-sm border border-border-default bg-bg-elevated p-5">
            <h2 id="question-dialog-title" className="text-body-md font-medium text-fg-primary">
              {editingIndex !== null ? 'Edit question' : 'Add question'}
            </h2>
            <div className="mt-4 grid gap-4">
              <label className="grid gap-2 text-body-sm text-fg-secondary">
                Question
                <textarea className={areaClass} value={questionDraft.text} onChange={(event) => handleDraftChange('text', event.target.value)} required />
              </label>
              <label className="relative grid gap-2 text-body-sm text-fg-secondary">
                Type
                <select className={`${selectClass} cursor-pointer`} value={questionDraft.type} onChange={(event) => handleDraftChange('type', event.target.value)}>
                  {QUESTION_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 bottom-3 h-4 w-4 text-fg-tertiary" aria-hidden="true" />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-body-sm text-fg-secondary">
                  Placeholder
                  <input className={fieldClass} value={questionDraft.placeholder} onChange={(event) => handleDraftChange('placeholder', event.target.value)} />
                </label>
                <label className="flex cursor-pointer items-center gap-3 self-end text-body-sm text-fg-primary">
                  <input
                    type="checkbox"
                    className="h-4 w-4 cursor-pointer accent-[var(--fg-brand)]"
                    checked={questionDraft.required}
                    onChange={(event) => handleDraftChange('required', event.target.checked)}
                  />
                  Required
                </label>
              </div>
              <label className="grid gap-2 text-body-sm text-fg-secondary">
                Help text
                <textarea className={areaClass} value={questionDraft.helpText} onChange={(event) => handleDraftChange('helpText', event.target.value)} />
              </label>

              {questionDraft.type === 'single_choice' ? (
                <fieldset className="grid gap-3 rounded-sm border border-border-default p-4">
                  <legend className="px-1 text-body-sm text-fg-secondary">Choices</legend>
                  {(questionDraft.options || []).map((option, index) => (
                    <div key={index} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                      <input className={fieldClass} aria-label="Option label" placeholder="Label" value={option.label} onChange={(event) => handleOptionChange(index, 'label', event.target.value)} />
                      <input className={fieldClass} aria-label="Option value" placeholder="Value" value={option.value} onChange={(event) => handleOptionChange(index, 'value', event.target.value)} />
                      <button type="button" aria-label="Remove option" onClick={() => removeOption(index)} className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-fg-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]">
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={addOption} className={`${actionClass} w-fit cursor-pointer`}>Add option</button>
                </fieldset>
              ) : null}

              {questionDraft.type === 'rating' ? (
                <fieldset className="grid gap-3 rounded-sm border border-border-default p-4 sm:grid-cols-4">
                  <legend className="px-1 text-body-sm text-fg-secondary">Rating</legend>
                  <label className="grid gap-2 text-body-sm text-fg-secondary">
                    Minimum
                    <input className={fieldClass} type="number" min="1" max="10" value={questionDraft.ratingConfig.min} onChange={(event) => handleDraftChange('ratingConfig', { ...questionDraft.ratingConfig, min: Number(event.target.value) })} />
                  </label>
                  <label className="grid gap-2 text-body-sm text-fg-secondary">
                    Maximum
                    <input className={fieldClass} type="number" min="1" max="10" value={questionDraft.ratingConfig.max} onChange={(event) => handleDraftChange('ratingConfig', { ...questionDraft.ratingConfig, max: Number(event.target.value) })} />
                  </label>
                  <label className="grid gap-2 text-body-sm text-fg-secondary">
                    Low label
                    <input className={fieldClass} value={questionDraft.ratingConfig.labels.min} onChange={(event) => handleDraftChange('ratingConfig', { ...questionDraft.ratingConfig, labels: { ...questionDraft.ratingConfig.labels, min: event.target.value } })} />
                  </label>
                  <label className="grid gap-2 text-body-sm text-fg-secondary">
                    High label
                    <input className={fieldClass} value={questionDraft.ratingConfig.labels.max} onChange={(event) => handleDraftChange('ratingConfig', { ...questionDraft.ratingConfig, labels: { ...questionDraft.ratingConfig.labels, max: event.target.value } })} />
                  </label>
                </fieldset>
              ) : null}

              <div className="rounded-sm border border-border-default bg-bg-secondary p-4">
                <p className="text-body-sm text-fg-secondary">Preview</p>
                <p className="mt-2 text-body-md font-medium text-fg-primary">
                  {questionDraft.text || 'Question text'}
                  {questionDraft.required ? <span className="text-fg-error"> *</span> : null}
                </p>
                {questionDraft.helpText ? <p className="mt-1 text-body-sm text-fg-secondary">{questionDraft.helpText}</p> : null}
                <div className="mt-3">
                  <QuestionPreview question={questionDraft} />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={closeQDialog} className={actionClass}>Cancel</button>
              <button
                type="button"
                onClick={saveQuestion}
                disabled={!questionDraft.text.trim()}
                className="h-10 cursor-pointer rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {editingIndex !== null ? 'Update question' : 'Add question'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AdminPage>
  );
};

const QuestionPreview = ({ question }) => {
  if (question.type === 'textarea') {
    return <textarea disabled className={areaClass} placeholder={question.placeholder || 'Enter a detailed answer'} />;
  }
  if (question.type === 'yesno') {
    return (
      <div className="flex gap-2">
        <button type="button" disabled className={actionClass}>Yes</button>
        <button type="button" disabled className={actionClass}>No</button>
      </div>
    );
  }
  if (question.type === 'single_choice') {
    return (
      <ul className="grid gap-2">
        {(question.options || []).map((option, index) => (
          <li key={index} className="text-body-sm text-fg-primary">{option.label || 'Untitled choice'}</li>
        ))}
      </ul>
    );
  }
  if (question.type === 'rating') {
    const min = question.ratingConfig?.min || 1;
    const max = question.ratingConfig?.max || 5;
    const count = Math.max(1, Math.min(10, max - min + 1));
    return (
      <div>
        <p className="text-body-sm text-fg-secondary">
          {question.ratingConfig?.labels?.min || 'Low'} to {question.ratingConfig?.labels?.max || 'High'}
        </p>
        <div className="mt-2 flex gap-1 text-fg-tertiary">
          {Array.from({ length: count }, (_, index) => (
            <Star key={index} className="h-4 w-4" aria-hidden="true" />
          ))}
        </div>
      </div>
    );
  }
  return <input disabled className={fieldClass} placeholder={question.placeholder || 'Enter an answer'} />;
};

export default ReferenceQuestion;
