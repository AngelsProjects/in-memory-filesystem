'use client';

import { Fragment } from 'react';
import { breadcrumbs } from '../../lib/path-display';

/** Root-anchored breadcrumb. Each ancestor segment navigates to its path. */
export function Breadcrumb({
  path,
  onNavigate,
}: {
  path: string;
  onNavigate: (path: string) => void;
}) {
  const crumbs = breadcrumbs(path);
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {crumbs.map((c, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <Fragment key={c.path}>
            {i > 1 && <span className="crumb-sep" aria-hidden="true">/</span>}
            <button
              type="button"
              className={`crumb${isLast ? ' current' : ''}`}
              onClick={() => { onNavigate(c.path); }}
              aria-current={isLast ? 'page' : undefined}
            >
              {c.name}
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
}
