import { describe, expect, it } from 'vitest';
import {
  mkdirSchema,
  touchSchema,
  writeSchema,
  mvSchema,
  pathQuerySchema,
  findQuerySchema,
} from '../../lib/server/validation.js';

describe('validation schemas', () => {
  it('mkdirSchema accepts {path}', () => {
    expect(mkdirSchema.safeParse({ path: '/a' }).success).toBe(true);
  });
  it('mkdirSchema rejects missing path', () => {
    expect(mkdirSchema.safeParse({}).success).toBe(false);
  });
  it('writeSchema requires path and content', () => {
    expect(writeSchema.safeParse({ path: '/a', content: 'hi' }).success).toBe(true);
    expect(writeSchema.safeParse({ path: '/a' }).success).toBe(false);
  });
  it('mvSchema accepts a plain destination name', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: 'y.txt' }).success).toBe(true);
  });
  it('mvSchema rejects a destination containing a slash', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: 'sub/y.txt' }).success).toBe(false);
  });
  it('mvSchema rejects an empty destination', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: '' }).success).toBe(false);
  });
  it('pathQuerySchema requires non-empty path', () => {
    expect(pathQuerySchema.safeParse({ path: '/a' }).success).toBe(true);
    expect(pathQuerySchema.safeParse({ path: '' }).success).toBe(false);
  });
  it('findQuerySchema requires path and name', () => {
    expect(findQuerySchema.safeParse({ path: '/', name: 'x' }).success).toBe(true);
    expect(findQuerySchema.safeParse({ path: '/' }).success).toBe(false);
  });

  it('touchSchema accepts {path}', () => {
    expect(touchSchema.safeParse({ path: '/a.txt' }).success).toBe(true);
    expect(touchSchema.safeParse({}).success).toBe(false);
  });

  // Strict-schema tests: unknown extra fields must be rejected (not silently stripped).
  it('mkdirSchema rejects unknown extra fields', () => {
    expect(mkdirSchema.safeParse({ path: '/a', extra: true }).success).toBe(false);
  });
  it('touchSchema rejects unknown extra fields', () => {
    expect(touchSchema.safeParse({ path: '/a', extra: true }).success).toBe(false);
  });
  it('writeSchema rejects unknown extra fields', () => {
    expect(writeSchema.safeParse({ path: '/a', content: 'hi', extra: true }).success).toBe(false);
  });
  it('mvSchema rejects unknown extra fields', () => {
    expect(mvSchema.safeParse({ path: '/a/x.txt', destination: 'y.txt', extra: true }).success).toBe(false);
  });
  it('findQuerySchema rejects unknown extra fields', () => {
    expect(findQuerySchema.safeParse({ path: '/', name: 'x', extra: true }).success).toBe(false);
  });
  it('pathQuerySchema rejects unknown extra fields', () => {
    expect(pathQuerySchema.safeParse({ path: '/', extra: true }).success).toBe(false);
  });
});
