import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Wait for known UI interceptors that can steal clicks during session init.
 */
async function waitForBuildClickInterceptorsToClear(
  page: Page,
  target: Locator,
  options?: { timeout?: number },
): Promise<void> {
  const timeout = options?.timeout ?? 120_000;
  const deadline = Date.now() + timeout;

  // Known interceptors from the user-provided Playwright call log.
  const statusOverlayText = page
    .getByText(/preparing container|optimizing your workspace/i)
    .first();
  const codeEditorIframe = page.locator('iframe[title="Code Editor"]').first();

  while (Date.now() < deadline) {
    await target.scrollIntoViewIfNeeded().catch(() => undefined);

    const statusVisible = await statusOverlayText.isVisible().catch(() => false);
    const iframeVisible = await codeEditorIframe.isVisible().catch(() => false);

    if (!statusVisible && !iframeVisible) return;
    await page.waitForTimeout(250);
  }
}

/**
 * PUBLIC_INTERFACE
 * Click a target while handling transient click interceptors/overlays.
 */
export async function clickWithInterceptionHandling(
  page: Page,
  target: Locator,
  options?: { timeout?: number },
): Promise<void> {
  const timeout = options?.timeout ?? 120_000;

  await expect(target).toBeVisible({ timeout });
  await expect(target).toBeEnabled({ timeout });
  await target.scrollIntoViewIfNeeded().catch(() => undefined);

  // Preferred: wait for blockers to clear, then normal click.
  await waitForBuildClickInterceptorsToClear(page, target, { timeout });
  try {
    await target.click({ timeout: Math.min(timeout, 15_000) });
    return;
  } catch {
    // escalate
  }

  // Next: click element center via mouse (helps if it re-renders mid-click).
  await waitForBuildClickInterceptorsToClear(page, target, { timeout });
  try {
    const box = await target.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, {
        timeout: 15_000,
      });
      return;
    }
  } catch {
    // escalate
  }

  // Last resort: force click after waiting for known interceptors.
  await waitForBuildClickInterceptorsToClear(page, target, { timeout });
  await target.click({ timeout: Math.min(timeout, 15_000), force: true });
}
