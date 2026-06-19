'use client';

import { useRef } from 'react';
import type { Entry } from '../../lib/types';

interface ListingProps {
  entries: Entry[];
  optimisticNames: ReadonlySet<string>;
  onOpenDir: (name: string) => void;
  onOpenFile: (name: string) => void;
  onRename: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}

/** Keyboard-navigable directory listing. Arrow keys move; Enter activates a row. */
export function Listing({
  entries,
  optimisticNames,
  onOpenDir,
  onOpenFile,
  onRename,
  onDelete,
}: ListingProps) {
  const rowsRef = useRef<(HTMLLIElement | null)[]>([]);

  if (entries.length === 0) {
    return <div className="empty">— empty directory —</div>;
  }

  function activate(entry: Entry) {
    if (entry.kind === 'dir') onOpenDir(entry.name);
    else onOpenFile(entry.name);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLLIElement>, index: number, entry: Entry) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      rowsRef.current[Math.min(index + 1, entries.length - 1)]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      rowsRef.current[Math.max(index - 1, 0)]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      activate(entry);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onDelete(entry);
    }
  }

  return (
    <ul className="listing" role="listbox" aria-label="Directory contents">
      {entries.map((entry, i) => {
        const optimistic = optimisticNames.has(entry.name);
        return (
          <li
            key={entry.name}
            ref={(el) => {
              rowsRef.current[i] = el;
            }}
            className={`row${optimistic ? ' optimistic' : ''}`}
            role="option"
            aria-selected={false}
            tabIndex={0}
            onKeyDown={(e) => { onKeyDown(e, i, entry); }}
            onDoubleClick={() => { activate(entry); }}
          >
            <span className={`icon ${entry.kind}`} aria-hidden="true">
              {entry.kind === 'dir' ? '▸' : '·'}
            </span>
            <span
              className="name"
              role="button"
              tabIndex={-1}
              onClick={() => { activate(entry); }}
              title={entry.name}
            >
              {entry.name}
              {entry.kind === 'dir' ? '/' : ''}
            </span>
            <span className="actions">
              <button
                type="button"
                className="icon-btn"
                onClick={() => { onRename(entry); }}
                aria-label={`Rename ${entry.name}`}
                disabled={entry.kind === 'dir'}
                title={entry.kind === 'dir' ? 'Rename supports files only' : 'Rename'}
              >
                rename
              </button>
              <button
                type="button"
                className="icon-btn danger"
                onClick={() => { onDelete(entry); }}
                aria-label={`Delete ${entry.name}`}
              >
                del
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
