import { expect, type Locator, type Page } from "@playwright/test";
import { clickWithInterceptionHandling } from "./interceptors";

/**
 * PUBLIC_INTERFACE
 * Click a locator after asserting it is visible.
 */
export async function safeClick(
  locator: Locator,
  options?: { timeout?: number },
): Promise<void> {
  const timeout = options?.timeout ?? 30_000;
  await expect(locator).toBeVisible({ timeout });

  /**
   * If the click is intermittently intercepted by transient overlays (common during
   * navigation / session init), fall back to the shared interception-handling click.
   *
   * We keep the normal click as the fast path because it's cheaper and fails loudly
   * when the locator is wrong.
   */
  try {
    await locator.click({ timeout });
  } catch {
    const page = locator.page();
    await clickWithInterceptionHandling(page, locator, { timeout });
  }
}

/**
 * PUBLIC_INTERFACE
 * Fill a locator after asserting it is visible.
 */
export async function safeFill(
  locator: Locator,
  value: string,
  options?: { timeout?: number },
): Promise<void> {
  const timeout = options?.timeout ?? 30_000;
  await expect(locator).toBeVisible({ timeout });
  await locator.fill(value, { timeout });
}

/**
 * PUBLIC_INTERFACE
 * Best-effort screenshot helper (won't fail the test if filesystem path is unavailable).
 */
export async function safeScreenshot(page: Page, name: string): Promise<void> {
  try {
    await page.screenshot({ path: `test-results/${name}.png`, fullPage: true });
  } catch {
    // Ignore: artifact folder may not exist locally; Playwright will still attach artifacts in CI.
  }
}
