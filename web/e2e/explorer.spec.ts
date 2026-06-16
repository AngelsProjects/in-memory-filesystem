/**
 * E2E tests for the In-Browser File Explorer.
 *
 * The seeded tree is:
 *   /
 *   ├── school/
 *   │   ├── homework/
 *   │   │   └── math.txt
 *   │   └── notes.txt
 *   └── docs/
 *       └── math.txt
 *
 * The server resets state only on restart, so tests that create/delete nodes
 * use unique names (prefixed with the test title slug) to stay independent.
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
async function currentPath(page: Page): Promise<string> {
  const url = new URL(page.url());
  return url.searchParams.get('path') ?? '/';
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe('File Explorer E2E', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Wait until the listing renders (seeded tree has school/ at root)
    await expect(page.locator('.listing')).toBeVisible({ timeout: 10_000 });
  });

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------

  test('navigate into subdirectory via breadcrumb and listing double-click', async ({ page }) => {
    // Double-click school/ entry in the listing
    await page.locator('.listing .name', { hasText: 'school' }).dblclick();
    await expect(page).toHaveURL(/path=%2Fschool/);

    // Breadcrumb should show root + school
    const crumbs = page.locator('.crumbs button');
    await expect(crumbs).toHaveCount(2);
    await expect(crumbs.nth(1)).toHaveText('school');

    // homework/ should be visible in the listing
    await waitForEntry(page, 'homework');

    // Navigate deeper via breadcrumb click on root
    await crumbs.nth(0).click();
    await expect(page).toHaveURL(/path=%2F|^\//);
    await waitForEntry(page, 'school');
  });

  // -------------------------------------------------------------------------
  // Create directory
  // -------------------------------------------------------------------------

  test('create a new directory and verify it appears in listing', async ({ page }) => {
    const dirName = 'e2e-newdir-1';
    const dialogReady = acceptNextDialog(page, dirName);
    await page.locator('button', { hasText: '+ Dir' }).click();
    await dialogReady;
    await waitForEntry(page, dirName);
  });

  // -------------------------------------------------------------------------
  // Create file, write content, read it back
  // -------------------------------------------------------------------------

  test('create a file, write content, read it back via viewer modal', async ({ page }) => {
    const fileName = 'e2e-note.txt';

    // Create the file
    const dialogReady = acceptNextDialog(page, fileName);
    await page.locator('button', { hasText: '+ File' }).click();
    await dialogReady;
    await waitForEntry(page, fileName);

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

    // Create source file
    const createDialog = acceptNextDialog(page, src);
    await page.locator('button', { hasText: '+ File' }).click();
    await createDialog;
    await waitForEntry(page, src);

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

    // Create
    const dlg = acceptNextDialog(page, name);
    await page.locator('button', { hasText: '+ File' }).click();
    await dlg;
    await waitForEntry(page, name);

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

    // Create
    const dlg = acceptNextDialog(page, name);
    await page.locator('button', { hasText: '+ Dir' }).click();
    await dlg;
    await waitForEntry(page, name);

    // Delete
    const row = page.locator('.row', { has: page.locator('.name', { hasText: name }) });
    await row.locator('button', { hasText: 'del' }).click();
    await waitForEntryGone(page, name);
  });

  // -------------------------------------------------------------------------
  // Find
  // -------------------------------------------------------------------------

  test('find box: search math.txt under /, confirms 2 results as clickable paths', async ({
    page,
  }) => {
    // Type in the find box and submit
    await page.locator('#find-input').fill('math.txt');
    await page.locator('button[type="submit"]', { hasText: 'find' }).click();

    // Results panel should appear with exactly 2 matches
    const results = page.locator('.results');
    await expect(results).toBeVisible({ timeout: 5000 });
    const items = results.locator('li button');
    await expect(items).toHaveCount(2);

    // Each result should be a non-empty path string
    const first = await items.nth(0).textContent();
    const second = await items.nth(1).textContent();
    expect(first).toMatch(/math\.txt/);
    expect(second).toMatch(/math\.txt/);

    // Clicking a result navigates to its parent directory (school/homework or docs)
    await items.nth(0).click();
    await page.waitForURL(
      (url) => {
        const p = url.searchParams.get('path') ?? '/';
        return p === '/school/homework' || p === '/docs';
      },
      { timeout: 5000 },
    );
    const path = await currentPath(page);
    expect(path).toMatch(/^\/(?:school\/homework|docs)$/);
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
    const d1 = acceptNextDialog(page, name);
    await page.locator('button', { hasText: '+ Dir' }).click();
    await d1;
    await waitForEntry(page, name);

    // Count entries before duplicate attempt
    const before = await page.locator('.listing .row').count();

    // Attempt duplicate
    const d2 = acceptNextDialog(page, name);
    await page.locator('button', { hasText: '+ Dir' }).click();
    await d2;

    // Error banner should appear (.banner is the app's error div, not Next.js's route announcer)
    const banner = page.locator('.banner');
    await expect(banner).toBeVisible({ timeout: 5000 });

    // Listing count must be same (optimistic add reverted)
    await expect(page.locator('.listing .row')).toHaveCount(before, { timeout: 5000 });

    // Verify the server returned NAME_COLLISION (409) for the duplicate.
    // This guards against a regression where NameCollisionError instanceof check fails.
    const dupResponse = mkdirResponses.at(-1);
    expect(dupResponse?.status, `Expected 409 but got ${dupResponse?.status}; body: ${dupResponse?.body}`).toBe(409);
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
