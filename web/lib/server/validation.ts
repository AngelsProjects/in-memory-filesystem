import { z } from 'zod';

const path = z.string().min(1, 'path is required');

/** Query schema for endpoints that take only a `?path=`. */
export const pathQuerySchema = z.object({ path }).strict();

/** Query schema for `find`: a directory `path` and an exact `name`. */
export const findQuerySchema = z.object({ path, name: z.string().min(1, 'name is required') }).strict();

export const mkdirSchema = z.object({ path }).strict();
export const touchSchema = z.object({ path }).strict();
export const writeSchema = z.object({ path, content: z.string() }).strict();

/** `mv`: boundary regex rejects path separators before core sees it (defense in depth). */
export const mvSchema = z.object({
  path,
  destination: z
    .string()
    .min(1)
    .regex(/^[^/]+$/, 'destination must be a plain name with no path separators'),
}).strict();
