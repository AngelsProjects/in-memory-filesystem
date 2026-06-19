'use client';

import { useState } from 'react';

/** Top toolbar: create file/dir, find-by-name, and a pending indicator. */
export function Toolbar({
  pending,
  onNewFile,
  onNewDir,
  onFind,
}: {
  pending: boolean;
  onNewFile: (name: string) => void;
  onNewDir: (name: string) => void;
  onFind: (name: string) => void;
}) {
  const [findName, setFindName] = useState('');

  function prompt(kind: 'file' | 'directory', submit: (name: string) => void) {
    const name = window.prompt(`New ${kind} name:`);
    if (name !== null && name.trim() !== '') submit(name.trim());
  }

  return (
    <div className="toolbar">
      <button type="button" className="btn btn-accent" onClick={() => { prompt('file', onNewFile); }}>
        <span className="glyph">+</span> File
      </button>
      <button type="button" className="btn btn-accent" onClick={() => { prompt('directory', onNewDir); }}>
        <span className="glyph">+</span> Dir
      </button>

      {pending && (
        <span className="pending" role="status">
          working…
        </span>
      )}

      <span className="spacer" />

      <form
        className="find"
        onSubmit={(e) => {
          e.preventDefault();
          if (findName.trim() !== '') onFind(findName.trim());
        }}
      >
        <label className="sr-only" htmlFor="find-input">
          Find by exact name
        </label>
        <input
          id="find-input"
          value={findName}
          onChange={(e) => { setFindName(e.target.value); }}
          placeholder="find name…"
          autoComplete="off"
        />
        <button type="submit" className="btn">
          find
        </button>
      </form>
    </div>
  );
}
