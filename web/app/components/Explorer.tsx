'use client';

import { useCallback, useEffect, useOptimistic, useState, useTransition } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { fsApi, FsApiError } from '../../lib/api-client';
import type { Entry } from '../../lib/types';
import { joinPath, parentOf } from '../../lib/path-display';
import { Breadcrumb } from './Breadcrumb';
import { Toolbar } from './Toolbar';
import { Listing } from './Listing';
import { FileModal } from './FileModal';

type OptimisticAction =
  | { type: 'add'; entry: Entry }
  | { type: 'remove'; name: string };

function reduceOptimistic(state: Entry[], action: OptimisticAction): Entry[] {
  if (action.type === 'add') {
    // Guard against a duplicate key during the window where the optimistic add
    // still applies but `refresh` has already loaded the real entry.
    if (state.some((e) => e.name === action.entry.name)) return state;
    return [...state, action.entry];
  }
  return state.filter((e) => e.name !== action.name);
}

/** The stateless explorer: current path lives in `?path=`; no FS tree client-side. */
export function Explorer() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const path = searchParams.get('path') ?? '/';

  const [entries, setEntries] = useState<Entry[]>([]);
  const [optimisticEntries, applyOptimistic] = useOptimistic(entries, reduceOptimistic);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [openFile, setOpenFile] = useState<string | null>(null);
  const [findResults, setFindResults] = useState<{ name: string; matches: string[] } | null>(null);

  const optimisticNames = new Set(
    optimisticEntries.filter((e) => !entries.includes(e)).map((e) => e.name),
  );

  const showError = useCallback((message: string) => { setError(message); }, []);
  const closeFile = useCallback(() => { setOpenFile(null); }, []);

  const refresh = useCallback(
    async (target: string, clearError = false) => {
      try {
        const { entries: next } = await fsApi.ls(target);
        setEntries(next);
        // Only clear errors when refreshing due to navigation (clearError=true), not
        // after mutations — mutation errors should stay visible until the user dismisses.
        if (clearError) setError(null);
      } catch (err: unknown) {
        setEntries([]);
        setError(err instanceof FsApiError ? `${target}: ${err.message}` : 'Failed to list directory');
      }
    },
    [],
  );

  // Reload listing whenever the path changes; also clear any prior error.
  // `refresh` awaits the API before any setState, so this is data-fetching on a
  // param change (allowed by React) — not a synchronous cascading render. The
  // lint rule cannot see across the await, so we disable it for this line only.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh(path, true);
  }, [path, refresh]);

  function navigate(target: string) {
    setFindResults(null);
    startTransition(() => {
      router.push(`/?path=${encodeURIComponent(target)}`);
    });
  }

  /** Run a mutation with an optimistic listing change, then reconcile by reloading. */
  function mutate(optimistic: OptimisticAction, run: () => Promise<unknown>) {
    setError(null);
    startTransition(async () => {
      applyOptimistic(optimistic);
      try {
        await run();
      } catch (err: unknown) {
        setError(err instanceof FsApiError ? err.message : 'Operation failed');
      }
      await refresh(path);
    });
  }

  function newFile(name: string) {
    mutate({ type: 'add', entry: { name, kind: 'file' } }, () => fsApi.touch(joinPath(path, name)));
  }
  function newDir(name: string) {
    mutate({ type: 'add', entry: { name, kind: 'dir' } }, () => fsApi.mkdir(joinPath(path, name)));
  }
  function remove(entry: Entry) {
    const full = joinPath(path, entry.name);
    mutate({ type: 'remove', name: entry.name }, () =>
      entry.kind === 'dir' ? fsApi.rmdir(full) : fsApi.rm(full),
    );
  }
  function rename(entry: Entry) {
    const dest = window.prompt(`Rename "${entry.name}" to:`, entry.name);
    if (dest === null || dest.trim() === '' || dest.trim() === entry.name) return;
    mutate({ type: 'remove', name: entry.name }, () =>
      fsApi.mv(joinPath(path, entry.name), dest.trim()),
    );
  }

  function find(name: string) {
    setError(null);
    startTransition(async () => {
      try {
        const { matches } = await fsApi.find(path, name);
        setFindResults({ name, matches });
      } catch (err: unknown) {
        setError(err instanceof FsApiError ? err.message : 'Find failed');
      }
    });
  }

  function openResult(match: string) {
    setFindResults(null);
    const parent = parentOf(match);
    navigate(parent);
  }

  return (
    <div className="shell">
      <div className="titlebar">
        <h1>
          <span className="prompt">$</span> fs explorer
        </h1>
        <span className="sub">stateless · path-based · in-memory</span>
      </div>

      <div className="panel">
        <Breadcrumb path={path} onNavigate={navigate} />
        <Toolbar pending={isPending} onNewFile={newFile} onNewDir={newDir} onFind={find} />
        <Listing
          entries={optimisticEntries}
          optimisticNames={optimisticNames}
          onOpenDir={(name) => { navigate(joinPath(path, name)); }}
          onOpenFile={(name) => { setOpenFile(joinPath(path, name)); }}
          onRename={rename}
          onDelete={remove}
        />

        {findResults && (
          <div className="results">
            <h3>
              find “{findResults.name}” — {findResults.matches.length} result
              {findResults.matches.length === 1 ? '' : 's'}
            </h3>
            {findResults.matches.length === 0 ? (
              <p className="empty" style={{ padding: '8px' }}>
                no matches
              </p>
            ) : (
              <ul>
                {findResults.matches.map((m) => (
                  <li key={m}>
                    <button type="button" onClick={() => { openResult(m); }}>
                      {m}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div aria-live="polite">
        {error && (
          <div className="banner" role="alert">
            <span>⚠ {error}</span>
            <button type="button" onClick={() => { setError(null); }} aria-label="Dismiss error">
              ✕
            </button>
          </div>
        )}
      </div>

      {openFile && (
        <FileModal path={openFile} onClose={closeFile} onError={showError} />
      )}
    </div>
  );
}
