import { ChevronDown, ChevronUp, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { actionClass, selectClass } from '../admin/RecordCard';
import { Badge } from '../ui/badge';

const fieldClass =
  'h-10 w-full rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const areaClass =
  'min-h-20 w-full rounded-sm border border-border-default bg-bg-elevated px-3 py-2 text-body-sm text-fg-primary placeholder:text-fg-tertiary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]';

const iconButton =
  'inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled';

const EditorCreateQuestionnaire = ({
  open,
  onClose,
  onSave,
  isEditing,
  formMeta,
  setFormMeta,
  formQuestions,
  openQDialog,
  editQuestion,
  deleteQuestion,
  moveQuestion,
  showPreview,
  setShowPreview,
  saving,
  error,
  typeOf
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-bg-overlay p-4 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="questionnaire-editor-title" className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
        <header className="flex items-center justify-between gap-3 border-b border-border-default px-5 py-4">
          <h2 id="questionnaire-editor-title" className="text-body-md font-medium text-fg-primary">
            {isEditing ? 'Edit questionnaire' : 'Create questionnaire'}
          </h2>
          <button type="button" onClick={() => setShowPreview(!showPreview)} className={`${actionClass} cursor-pointer gap-2`}>
            <Eye className="h-4 w-4" aria-hidden="true" />
            {showPreview ? 'Hide preview' : 'Preview'}
          </button>
        </header>

        <div className={`grid min-h-0 flex-1 overflow-y-auto ${showPreview ? 'lg:grid-cols-2' : ''}`}>
          <div className="grid gap-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-body-sm text-fg-secondary sm:col-span-2">
                Name
                <input className={fieldClass} value={formMeta.name} onChange={(event) => setFormMeta((meta) => ({ ...meta, name: event.target.value }))} required />
              </label>
              <label className="grid gap-2 text-body-sm text-fg-secondary">
                Version
                <input className={fieldClass} value={formMeta.version} onChange={(event) => setFormMeta((meta) => ({ ...meta, version: event.target.value }))} />
              </label>
              <label className="relative grid gap-2 text-body-sm text-fg-secondary">
                Category
                <select className={`${selectClass} cursor-pointer`} value={formMeta.category} onChange={(event) => setFormMeta((meta) => ({ ...meta, category: event.target.value }))}>
                  <option value="reference_check">Reference check</option>
                  <option value="skill_assessment">Skill assessment</option>
                  <option value="background_check">Background check</option>
                  <option value="general">General</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 bottom-3 h-4 w-4 text-fg-tertiary" aria-hidden="true" />
              </label>
              <label className="grid gap-2 text-body-sm text-fg-secondary sm:col-span-2">
                Description
                <textarea className={areaClass} value={formMeta.description} onChange={(event) => setFormMeta((meta) => ({ ...meta, description: event.target.value }))} />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-body-md font-medium text-fg-primary">
                Questions <span className="tabular-nums text-fg-secondary">{formQuestions.length}</span>
              </h3>
              <button type="button" onClick={() => openQDialog()} className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add question
              </button>
            </div>

            {formQuestions.length === 0 ? (
              <p className="text-body-sm text-fg-secondary">No questions yet. Add the first question.</p>
            ) : (
              <ol className="grid gap-3">
                {formQuestions.map((question, index) => {
                  const type = typeOf(question.type);
                  return (
                    <li key={question._id || index} className="rounded-sm border border-border-default p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-body-md text-fg-primary">
                            <span className="tabular-nums">{index + 1}.</span> {question.text}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Badge variant="gray" size="lg">{type.label}</Badge>
                            {question.required ? <Badge variant="error" size="lg">Required</Badge> : null}
                          </div>
                        </div>
                        <div className="flex items-center">
                          <button type="button" aria-label="Edit question" onClick={() => editQuestion(index)} className={iconButton}>
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" aria-label="Delete question" onClick={() => deleteQuestion(index)} className={`${iconButton} text-fg-error`}>
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" aria-label="Move question up" onClick={() => moveQuestion(index, 'up')} disabled={index === 0} className={iconButton}>
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button type="button" aria-label="Move question down" onClick={() => moveQuestion(index, 'down')} disabled={index === formQuestions.length - 1} className={iconButton}>
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}

            {error ? <p className="text-body-sm text-fg-error" role="alert">{error}</p> : null}
          </div>

          {showPreview ? (
            <aside className="border-t border-border-default bg-bg-secondary p-5 lg:border-l lg:border-t-0">
              <h3 className="text-body-md font-medium text-fg-primary">Preview</h3>
              <p className="mt-4 text-body-md font-medium text-fg-primary">{formMeta.name || 'Untitled questionnaire'}</p>
              <p className="mt-2 text-body-sm text-fg-secondary">{formMeta.description || 'No description yet.'}</p>
              {formQuestions.length === 0 ? (
                <p className="mt-4 text-body-sm text-fg-secondary">Add questions to see them here.</p>
              ) : (
                <ol className="mt-4 grid gap-4">
                  {formQuestions.map((question, index) => (
                    <li key={question._id || index}>
                      <p className="text-body-md text-fg-primary">
                        <span className="tabular-nums">{index + 1}.</span> {question.text}
                        {question.required ? <span className="text-fg-error"> *</span> : null}
                      </p>
                      {question.helpText ? <p className="mt-1 text-body-sm text-fg-secondary">{question.helpText}</p> : null}
                    </li>
                  ))}
                </ol>
              )}
            </aside>
          ) : null}
        </div>

        <footer className="flex justify-end gap-2 border-t border-border-default px-5 py-4">
          <button type="button" onClick={onClose} className={actionClass}>Cancel</button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || !formMeta.name.trim() || formQuestions.length === 0}
            className="h-10 cursor-pointer rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save questionnaire'}
          </button>
        </footer>
      </div>
    </div>
  );
};

export default EditorCreateQuestionnaire;
