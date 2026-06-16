/** A breadcrumb item: a display name and the absolute path it navigates to. */
export interface Crumb {
  readonly name: string;
  readonly path: string;
}

/** Build root-anchored breadcrumbs for an absolute path. */
export function breadcrumbs(path: string): Crumb[] {
  const segments = path.split('/').filter((s) => s.length > 0);
  const crumbs: Crumb[] = [{ name: '/', path: '/' }];
  let acc = '';
  for (const seg of segments) {
    acc += `/${seg}`;
    crumbs.push({ name: seg, path: acc });
  }
  return crumbs;
}

/** Join a directory path and a child name into an absolute path. */
export function joinPath(dir: string, name: string): string {
  return dir === '/' ? `/${name}` : `${dir}/${name}`;
}

/** Absolute parent path; root's parent is root. */
export function parentOf(path: string): string {
  const segments = path.split('/').filter((s) => s.length > 0);
  segments.pop();
  return segments.length === 0 ? '/' : `/${segments.join('/')}`;
}
