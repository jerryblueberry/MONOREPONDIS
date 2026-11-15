import React, { useCallback, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { cn } from '../../../lib/cn';

const FIELD_STYLE_ID = 'rich-text-field-styles';

function ensureFieldStyles() {
  if (typeof document === 'undefined') return;
  const css = `
    .rich-text-field { width: 100%; overflow: hidden; }
    .rich-text-field .quill,
    .rich-text-field .ql-toolbar,
    .rich-text-field .ql-container { width: 100%; max-width: 100%; }
    .rich-text-field .ql-toolbar.ql-snow {
      border: 0;
      border-bottom: 1px solid var(--color-border-default);
      background: var(--color-bg-secondary);
      padding: 8px 12px;
    }
    .rich-text-field .ql-container.ql-snow {
      border: 0;
      font-family: inherit;
      background: transparent;
    }
    .rich-text-field .ql-editor {
      min-height: 0;
      line-height: 1.5;
    }
    .rich-text-field .ql-editor p {
      margin: 0 0 0.65em;
    }
    .rich-text-field .ql-editor p:last-child {
      margin-bottom: 0;
    }
    .rich-text-field .ql-editor ul,
    .rich-text-field .ql-editor ol {
      margin: 0;
      padding-left: 0;
    }
    .rich-text-field .ql-editor li {
      margin: 0 0 0.35em;
      line-height: 1.5;
    }
    .rich-text-field .ql-editor li:last-child {
      margin-bottom: 0;
    }
    .rich-text-field .ql-snow .ql-stroke {
      stroke: var(--color-fg-secondary);
    }
    .rich-text-field .ql-snow .ql-fill {
      fill: var(--color-fg-secondary);
    }
    .rich-text-field .ql-snow .ql-picker {
      color: var(--color-fg-secondary);
    }
    .rich-text-field .ql-snow.ql-toolbar button:hover .ql-stroke,
    .rich-text-field .ql-snow.ql-toolbar button.ql-active .ql-stroke {
      stroke: var(--color-fg-brand);
    }
    .rich-text-field .ql-snow.ql-toolbar button:hover .ql-fill,
    .rich-text-field .ql-snow.ql-toolbar button.ql-active .ql-fill {
      fill: var(--color-fg-brand);
    }
  `;
  let style = document.getElementById(FIELD_STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = FIELD_STYLE_ID;
    document.head.appendChild(style);
  }
  if (style.textContent !== css) style.textContent = css;
}

const FORMATS = [
  'header',
  'bold', 'italic', 'underline', 'strike',
  'list', 'bullet', 'indent',
  'blockquote', 'link', 'align',
];

export function plainTextLength(html) {
  if (!html) return 0;
  const node = document.createElement('div');
  node.innerHTML = html;
  return (node.textContent || '').replace(/\u00a0/g, ' ').trim().length;
}

/**
 * Shared rich text field. Professional summary and job descriptions both use this
 * so the toolbar, type, and border stay the same.
 */
export default function RichTextField({
  id,
  value = '',
  onChange,
  placeholder = '',
  maxLength = 1500,
  disabled = false,
  error = '',
  label,
  showCount = true,
  editorClassName = '[&_.ql-editor]:min-h-40',
}) {
  const [focused, setFocused] = useState(false);
  ensureFieldStyles();
  const count = plainTextLength(value);
  const nearLimit = count >= Math.floor(maxLength * 0.9);

  const modules = useMemo(() => ({
    toolbar: [
      [{ header: [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      [{ indent: '-1' }, { indent: '+1' }],
      ['blockquote', 'link'],
      [{ align: [] }],
      ['clean'],
    ],
    clipboard: { matchVisual: false },
  }), []);

  const handleChange = useCallback((content, _delta, _source, editor) => {
    const text = (editor?.getText?.() || '').replace(/\n$/, '');
    if (text.length > maxLength) return;
    onChange(text.length === 0 ? '' : content);
  }, [maxLength, onChange]);

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      {label || showCount ? (
        <div className="flex items-center justify-between gap-3">
          {label ? (
            <p className="text-body-sm font-medium text-fg-primary">{label}</p>
          ) : (
            <span />
          )}
          {showCount ? (
            <p
              className={cn(
                'text-body-sm tabular-nums',
                count >= maxLength ? 'text-fg-error' : nearLimit ? 'text-fg-warning' : 'text-fg-tertiary',
              )}
            >
              {count}/{maxLength}
            </p>
          ) : null}
        </div>
      ) : null}
      <div
        id={id}
        className={cn(
          'rich-text-field w-full overflow-hidden rounded-sm border bg-bg-secondary transition-colors',
          'border',
          error
            ? 'border-border-error'
            : focused
              ? 'border-border-brand bg-bg-primary shadow-none ring-0'
              : 'border-border-default hover:border-border-strong',
          '[&_.ql-toolbar.ql-snow]:flex [&_.ql-toolbar.ql-snow]:flex-wrap [&_.ql-toolbar.ql-snow]:border-0 [&_.ql-toolbar.ql-snow]:border-b [&_.ql-toolbar.ql-snow]:border-border-default [&_.ql-toolbar.ql-snow]:bg-bg-secondary',
          '[&_.ql-container.ql-snow]:border-0 [&_.ql-editor]:px-4 [&_.ql-editor]:py-3 [&_.ql-editor]:text-body-sm [&_.ql-editor]:text-fg-primary',
          '[&_.ql-editor.ql-blank::before]:left-4 [&_.ql-editor.ql-blank::before]:right-4 [&_.ql-editor.ql-blank::before]:text-fg-tertiary',
          editorClassName,
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <ReactQuill
          theme="snow"
          value={value || ''}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          modules={modules}
          formats={FORMATS}
          placeholder={placeholder}
          readOnly={disabled}
        />
      </div>
      {error ? (
        <p className="text-body-sm text-fg-error" role="alert">{error}</p>
      ) : null}
    </div>
  );
}

RichTextField.propTypes = {
  id: PropTypes.string,
  value: PropTypes.string,
  onChange: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  maxLength: PropTypes.number,
  disabled: PropTypes.bool,
  error: PropTypes.string,
  label: PropTypes.string,
  showCount: PropTypes.bool,
  editorClassName: PropTypes.string,
};
