/**
 * E2E tests for the In-Browser File Explorer.
 *
 * Each test suite calls POST /api/fs/reset (via global-setup or beforeEach)
 * so the filesystem starts with only root '/'. Tests that need specific
 * structure create it inline, keeping them independent of each other.
 */

import { test, expect, type Page, type Dialog } from '@playwright/test';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Accept the next dialog (window.prompt / window.confirm) with an optional value. */
function acceptNextDialog(page: Page, value = '') {
  return new Promise<void>((resolve) => {
    page.once('dialog', async (dialog: Dialog) => {
      await dialog.accept(value);
      resolve();
    });
  });
}

/** Wait for the listing to contain an item by display name (partial text). */
async function waitForEntry(page: Page, name: string) {
  await expect(page.locator('.listing .name', { hasText: name })).toBeVisible({ timeout: 5000 });
}

/** Wait for an entry to disappear from the listing. */
async function waitForEntryGone(page: Page, name: string) {
  await expect(page.locator('.listing .name', { hasText: name })).toHaveCount(0, {
    timeout: 5000,
  });
}

/** Return the current URL ?path= value. */
function currentPath(page: Page): string {
  const url = new URL(page.url());
  return url.searchParams.get('path') ?? '/';
}

/** Create a directory via the UI from root and return once it's visible. */
async function createDir(page: Page, name: string) {
  const dlg = acceptNextDialog(page, name);
  await page.locator('button', { hasText: '+ Dir' }).click();
  await dlg;
  await waitForEntry(page, name);
}

/** Create a file via the UI from the current directory and return once it's visible. */
async function createFile(page: Page, name: string) {
  const dlg = acceptNextDialog(page, name);
  await page.locator('button', { hasText: '+ File' }).click();
  await dlg;
  await waitForEntry(page, name);
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe('File Explorer E2E', () => {
  test.beforeEach(async ({ page }) => {
    // Reset filesystem to clean state (root only) before each test.
    await page.goto('/');
    await page.request.post('/api/fs/reset');
    await page.reload();
    // Root is empty after reset, so the listing renders the "empty directory"
    // placeholder — wait for the explorer shell, not `.listing` (which only
    // exists when there is at least one entry).
    await expect(page.locator('.shell')).toBeVisible({ timeout: 10_000 });
  });

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------

  test('navigate into subdirectory via breadcrumb and listing double-click', async ({ page }) => {
    // Create a directory to navigate into
    await createDir(page, 'school');

    // Double-click school/ entry in the listing
    await page.locator('.listing .name', { hasText: 'school' }).dblclick();
    await expect(page).toHaveURL(/path=%2Fschool/);

    // Breadcrumb should show root + school (2 buttons, no duplicate /)
    const crumbs = page.locator('.crumbs button');
    await expect(crumbs).toHaveCount(2);
    await expect(crumbs.nth(0)).toHaveText('/');
    await expect(crumbs.nth(1)).toHaveText('school');

    // Create a subdir inside school
    await createDir(page, 'homework');
    await waitForEntry(page, 'homework');

    // Navigate back to root via breadcrumb
    await crumbs.nth(0).click();
    await expect(page).toHaveURL(/path=%2F|^\//);
    await waitForEntry(page, 'school');
  });

  // -------------------------------------------------------------------------
  // Create directory
  // -------------------------------------------------------------------------

  test('create a new directory and verify it appears in listing', async ({ page }) => {
    const dirName = 'e2e-newdir-1';
    await createDir(page, dirName);
  });

  // -------------------------------------------------------------------------
  // Create file, write content, read it back
  // -------------------------------------------------------------------------

  test('create a file, write content, read it back via viewer modal', async ({ page }) => {
    const fileName = 'e2e-note.txt';

    await createFile(page, fileName);

    // Open it — click the name span (activates file)
    await page.locator('.listing .name', { hasText: fileName }).click();
    const modal = page.locator('.modal');
    await expect(modal).toBeVisible({ timeout: 5000 });

    // Type content into the textarea
    const textarea = modal.locator('textarea');
    await textarea.fill('hello from playwright');

    // Save
    await modal.locator('button', { hasText: 'save' }).click();
    await expect(modal).not.toBeVisible({ timeout: 5000 });

    // Re-open and verify content persisted
    await page.locator('.listing .name', { hasText: fileName }).click();
    await expect(page.locator('.modal textarea')).toHaveValue('hello from playwright', {
      timeout: 5000,
    });

    // Close
    await page.locator('.modal button', { hasText: 'cancel' }).click();
  });

  // -------------------------------------------------------------------------
  // Rename (mv)
  // -------------------------------------------------------------------------

  test('rename a file — old name gone, new name present', async ({ page }) => {
    const src = 'e2e-rename-src.txt';
    const dst = 'e2e-renamed-dst.txt';

    await createFile(page, src);

    // Click rename button on that entry
    const row = page.locator('.row', { has: page.locator('.name', { hasText: src }) });
    const renameDialog = acceptNextDialog(page, dst);
    await row.locator('button', { hasText: 'rename' }).click();
    await renameDialog;

    await waitForEntryGone(page, src);
    await waitForEntry(page, dst);
  });

  // -------------------------------------------------------------------------
  // Delete file
  // -------------------------------------------------------------------------

  test('delete a file and verify it is gone from listing', async ({ page }) => {
    const name = 'e2e-del-file.txt';

    await createFile(page, name);

    // Delete
    const row = page.locator('.row', { has: page.locator('.name', { hasText: name }) });
    await row.locator('button', { hasText: 'del' }).click();
    await waitForEntryGone(page, name);
  });

  // -------------------------------------------------------------------------
  // Delete directory
  // -------------------------------------------------------------------------

  test('delete a directory and verify it is gone from listing', async ({ page }) => {
    const name = 'e2e-del-dir';

    await createDir(page, name);

    // Delete
    const row = page.locator('.row', { has: page.locator('.name', { hasText: name }) });
    await row.locator('button', { hasText: 'del' }).click();
    await waitForEntryGone(page, name);
  });

  // -------------------------------------------------------------------------
  // Find
  // -------------------------------------------------------------------------

  test('find box: search for a name under /, confirms 2 results as clickable paths', async ({
    page,
  }) => {
    // Build a tree with two files of the same name in different directories.
    await createDir(page, 'alpha');
    await page.locator('.listing .name', { hasText: 'alpha' }).dblclick();
    await expect(page).toHaveURL(/path=%2Falpha/);
    await createFile(page, 'target.txt');

    // Navigate back to root
    await page.locator('.crumbs button').first().click();
    await expect(page).toHaveURL(/path=%2F|^\//);

    await createDir(page, 'beta');
    await page.locator('.listing .name', { hasText: 'beta' }).dblclick();
    await expect(page).toHaveURL(/path=%2Fbeta/);
    await createFile(page, 'target.txt');

    // Go back to root to run find
    await page.locator('.crumbs button').first().click();
    await expect(page).toHaveURL(/path=%2F|^\//);

    // Type in the find box and submit
    await page.locator('#find-input').fill('target.txt');
    await page.locator('button[type="submit"]', { hasText: 'find' }).click();

    // Results panel should appear with exactly 2 matches
    const results = page.locator('.results');
    await expect(results).toBeVisible({ timeout: 5000 });
    const items = results.locator('li button');
    await expect(items).toHaveCount(2);

    // Each result should contain the file name
    const first = await items.nth(0).textContent();
    const second = await items.nth(1).textContent();
    expect(first).toMatch(/target\.txt/);
    expect(second).toMatch(/target\.txt/);

    // Clicking a result navigates to its parent directory (alpha or beta)
    await items.nth(0).click();
    await page.waitForURL(
      (url) => {
        const p = url.searchParams.get('path') ?? '/';
        return p === '/alpha' || p === '/beta';
      },
      { timeout: 5000 },
    );
    const path = currentPath(page);
    expect(path).toMatch(/^\/(?:alpha|beta)$/);
  });

  // -------------------------------------------------------------------------
  // Error cases
  // -------------------------------------------------------------------------

  test('create duplicate name shows error toast, listing unchanged', async ({ page }) => {
    const name = 'e2e-dup-dir';

    // Intercept the mkdir API to record what the server actually returns.
    const mkdirResponses: { status: number; body: string }[] = [];
    await page.route('**/api/fs/mkdir', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      mkdirResponses.push({ status: response.status(), body });
      await route.fulfill({ response });
    });

    // Create first
    await createDir(page, name);

    // Count entries before duplicate attempt
    const before = await page.locator('.listing .row').count();

    // Attempt duplicate
    const d2 = acceptNextDialog(page, name);
    await page.locator('button', { hasText: '+ Dir' }).click();
    await d2;

    // Error banner should appear
    const banner = page.locator('.banner');
    await expect(banner).toBeVisible({ timeout: 5000 });

    // Listing count must be same (optimistic add reverted)
    await expect(page.locator('.listing .row')).toHaveCount(before, { timeout: 5000 });

    // Verify server returned NAME_COLLISION (409) for the duplicate.
    const dupResponse = mkdirResponses.at(-1);
    expect(
      dupResponse?.status,
      `Expected 409 but got ${String(dupResponse?.status)}; body: ${String(dupResponse?.body)}`,
    ).toBe(409);
  });

  test('navigate to non-existent path is handled gracefully (no crash)', async ({ page }) => {
    await page.goto('/?path=%2Fthis-does-not-exist');
    // The app should remain on the page — no unhandled error page
    await expect(page.locator('.shell')).toBeVisible({ timeout: 10_000 });
    // Error banner or empty listing — either is acceptable; just no crash
    const hasBanner = await page.locator('.banner').isVisible();
    const hasEmpty = await page.locator('.empty').isVisible();
    expect(hasBanner || hasEmpty).toBe(true);
  });
});
