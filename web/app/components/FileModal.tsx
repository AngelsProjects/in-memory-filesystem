'use client';

import { useEffect, useRef, useState } from 'react';
import { fsApi, FsApiError } from '../../lib/api-client';

interface FileModalProps {
  path: string;
  onClose: () => void;
  onError: (message: string) => void;
}

/** Modal file viewer/editor: read content, edit in a textarea, save via write. */
export function FileModal({ path, onClose, onError }: FileModalProps) {
  const [content, setContent] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<Element | null>(null);

  // Load content on open.
  useEffect(() => {
    previousFocus.current = document.activeElement;
    let cancelled = false;
    fsApi
      .read(path)
      .then((r) => {
        if (cancelled) return;
        setContent(r.content);
        setDraft(r.content);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        onError(err instanceof FsApiError ? err.message : 'Failed to read file');
        onClose();
      });
    return () => {
      cancelled = true;
    };
  }, [path, onClose, onError]);

  // Move focus into the modal once content arrives; restore on unmount.
  useEffect(() => {
    if (content !== null) textareaRef.current?.focus();
  }, [content]);

  useEffect(() => {
    return () => {
      if (previousFocus.current instanceof HTMLElement) previousFocus.current.focus();
    };
  }, []);

  // Focus trap + Escape.
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusable = e.currentTarget.querySelectorAll<HTMLElement>(
      'button, textarea, [href], input, [tabindex]:not([tabindex="-1"])',
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  function save() {
    setSaving(true);
    fsApi
      .write(path, draft)
      .then(() => {
        setContent(draft);
        onClose();
      })
      .catch((err: unknown) => {
        onError(err instanceof FsApiError ? err.message : 'Failed to write file');
      })
      .finally(() => { setSaving(false); });
  }

  const dirty = content !== null && draft !== content;

  return (
    <div className="overlay" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`File ${path}`}
        onKeyDown={onKeyDown}
        onMouseDown={(e) => { e.stopPropagation(); }}
      >
        <header>
          <span className="glyph" aria-hidden="true">
            ·
          </span>
          <span className="path">{path}</span>
          <button ref={closeRef} type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            esc ✕
          </button>
        </header>

        {content === null ? (
          <div className="loading">reading…</div>
        ) : (
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => { setDraft(e.target.value); }}
            spellCheck={false}
            aria-label="File contents"
          />
        )}

        <footer>
          <button type="button" className="btn" onClick={onClose}>
            cancel
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={save}
            disabled={saving || content === null || !dirty}
          >
            {saving ? 'saving…' : 'save'}
          </button>
        </footer>
      </div>
    </div>
  );
}
