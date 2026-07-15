import { expect, type Locator, type Page } from "@playwright/test";
import { escapeRegexLiteral } from "../support/strings";
import { safeClick } from "../support/actions";
import { clickWithInterceptionHandling } from "../support/interceptors";

export class BlueprintPage {
  constructor(private readonly page: Page) {}

  private blueprintHeading(): Locator {
    return this.page.getByRole("heading", { name: /blueprint/i }).first();
  }

  private thirdPartyHeading(): Locator {
    return this.page
      .getByRole("heading", { name: /third[- ]party integrations/i })
      .or(this.page.getByText(/third[- ]party integrations/i))
      .first();
  }

  private githubLabel(): Locator {
    return this.page.getByText(/^github$/i).first();
  }

  private startSessionButton(): Locator {
    return this.page
      .getByRole("button", { name: /start session/i })
      .or(this.page.getByRole("button", { name: /start/i }))
      .first();
  }

  private buildCompleteAppCta(): Locator {
    // Inline the "buildCompleteAppCta" locator behavior to avoid relying on missing repo-local locator modules.
    // Prefer role button name match; fallback to text then clickable ancestor.
    const byRole = this.page.getByRole("button", {
      name: /build the complete app/i,
    });
    // Prefer a pure CSS/Playwright locator first (avoids XPath engine edge cases).
    const byHasText = this.page.locator("button", {
      hasText: /build the complete app/i,
    });

    // Text node fallback: find the nearest clickable ancestor.
    // NOTE: Do NOT use XPath unions that include repeated "xpath=" segments; that can yield a boolean
    // and trigger: "The result is not a node set..." during Playwright visibility checks.
    const byText = this.page.getByText(/build the complete app/i).first();
    const buttonAncestor = byText
      .locator("xpath=ancestor-or-self::button[1]")
      .first();
    const roleButtonAncestor = byText
      .locator('xpath=ancestor::*[@role="button"][1]')
      .first();
    const linkRoleButtonAncestor = byText
      .locator('xpath=ancestor-or-self::a[@role="button"][1]')
      .first();

    const clickableAncestor = buttonAncestor
      .or(linkRoleButtonAncestor)
      .or(roleButtonAncestor);

    return byRole.first().or(byHasText.first()).or(clickableAncestor).or(byText);
  }

  // PUBLIC_INTERFACE
  async expectOpened(): Promise<void> {
    await this.page.waitForLoadState("domcontentloaded", { timeout: 90_000 });

    const heading = this.blueprintHeading();

    await Promise.race([
      this.page.waitForURL(/blueprint|project/i, {
        timeout: 240_000,
      }).catch(() => undefined),
      heading.waitFor({ state: "visible", timeout: 240_000 }).catch(
        () => undefined,
      ),
    ]);

    if (await heading.isVisible().catch(() => false)) {
      await expect(heading).toBeVisible({ timeout: 60_000 });
    } else {
      await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
    }
  }

  // PUBLIC_INTERFACE
  async scrollToThirdPartyIntegrations(): Promise<void> {
    const thirdPartyHeading = this.thirdPartyHeading();
    const githubLabel = this.githubLabel();

    if (await thirdPartyHeading.isVisible().catch(() => false)) {
      await thirdPartyHeading.scrollIntoViewIfNeeded();
      await expect(thirdPartyHeading).toBeVisible({ timeout: 30_000 });
      return;
    }

    for (let i = 0; i < 12; i++) {
      if (await thirdPartyHeading.isVisible().catch(() => false)) {
        await thirdPartyHeading.scrollIntoViewIfNeeded();
        await expect(thirdPartyHeading).toBeVisible({ timeout: 30_000 });
        return;
      }
      if (await githubLabel.isVisible().catch(() => false)) {
        await githubLabel.scrollIntoViewIfNeeded().catch(() => undefined);
        return;
      }

      await this.page.mouse.wheel(0, 700);
      await this.page.waitForTimeout(150);
    }

    for (let i = 0; i < 3; i++) {
      if (await thirdPartyHeading.isVisible().catch(() => false)) {
        await thirdPartyHeading.scrollIntoViewIfNeeded();
        await expect(thirdPartyHeading).toBeVisible({ timeout: 30_000 });
        return;
      }
      if (await githubLabel.isVisible().catch(() => false)) {
        await githubLabel.scrollIntoViewIfNeeded().catch(() => undefined);
        return;
      }
      await this.page.keyboard.press("PageDown").catch(() => undefined);
      await this.page.waitForTimeout(200);
    }
  }

  // PUBLIC_INTERFACE
  async selectGitHubAccount(githubAccountName?: string): Promise<void> {
    await this.scrollToThirdPartyIntegrations();

    const integrationsSection = this.page
      .getByRole("heading", { name: /third[- ]party integrations/i })
      .locator('xpath=ancestor::*[self::section or self::div][1]')
      .first()
      .or(this.page.locator("body"));

    const githubLabel = integrationsSection
      .getByText(/^github$/i)
      .first()
      .or(this.githubLabel());
    await expect(githubLabel).toBeVisible({ timeout: 60_000 });

    const githubRow = githubLabel
      .locator('xpath=ancestor::*[self::div or self::section or self::li][1]')
      .first()
      .or(
        githubLabel
          .locator(
            'xpath=ancestor::*[self::div or self::section or self::li][2]',
          )
          .first(),
      )
      .or(
        githubLabel
          .locator(
            'xpath=ancestor::*[self::div or self::section or self::li][3]',
          )
          .first(),
      );

    await githubRow.scrollIntoViewIfNeeded().catch(() => undefined);

    const accountToSelect =
      (githubAccountName || "Abburi-dig").trim() || "Abburi-dig";
    const wantedExactRe = new RegExp(
      `^${escapeRegexLiteral(accountToSelect)}$`,
      "i",
    );

    const trigger = githubRow
      .locator('button[data-slot="select-trigger"][role="combobox"]')
      .first()
      .or(
        this.page
          .locator('button[data-slot="select-trigger"][role="combobox"]')
          .first(),
      )
      .or(githubRow.getByRole("combobox").first())
      .or(this.page.getByRole("combobox").first());

    await expect(trigger).toBeVisible({ timeout: 60_000 });
    await trigger.scrollIntoViewIfNeeded().catch(() => undefined);
    await trigger.click({ timeout: 60_000 });

    const listbox = this.page.getByRole("listbox").first();
    await expect(listbox).toBeVisible({ timeout: 60_000 });

    const option = listbox.getByRole("option", { name: wantedExactRe }).first();
    await expect(option).toBeVisible({ timeout: 60_000 });
    await option.click({ timeout: 60_000 });
  }

  // PUBLIC_INTERFACE
  async startSession(): Promise<void> {
    const startSessionButton = this.startSessionButton();
    await safeClick(startSessionButton, { timeout: 90_000 });

    const activeSessionCue = this.page
      .getByText(/active session|session started|connected|terminal|workspace/i)
      .or(this.page.getByRole("heading", { name: /session/i }));

    await Promise.race([
      this.page
        .waitForURL(/session|workspace|studio|editor|project/i, {
          timeout: 240_000,
        })
        .catch(() => undefined),
      activeSessionCue
        .first()
        .waitFor({ state: "visible", timeout: 240_000 })
        .catch(() => undefined),
      startSessionButton
        .waitFor({ state: "detached", timeout: 240_000 })
        .catch(() => undefined),
    ]);

    const overlay = this.page
      .locator('[aria-busy="true"]')
      .first()
      .or(this.page.locator('[data-loading="true"]').first());
    if (await overlay.isVisible().catch(() => false)) {
      await expect(overlay).toBeHidden({ timeout: 120_000 });
    }
  }

  // PUBLIC_INTERFACE
  async clickBuildCompleteApp(): Promise<void> {
    const buildButton = this.buildCompleteAppCta();
    await clickWithInterceptionHandling(this.page, buildButton, {
      timeout: 180_000,
    });
  }
}
