import { expect, type Locator, type Page } from "@playwright/test";
import { safeClick, safeFill, safeScreenshot } from "../support/actions";
import { escapeRegexLiteral } from "../support/strings";

export class LoginPage {
  constructor(private readonly page: Page) {}

  private emailInput(): Locator {
    return this.page
      .locator('input[type="email"]')
      .or(this.page.getByLabel(/email/i))
      .or(this.page.getByPlaceholder(/email/i))
      .or(this.page.locator('input[name="email"]'));
  }

  private passwordInput(): Locator {
    return this.page
      .locator('input[type="password"]')
      .or(this.page.getByLabel(/password/i))
      .or(this.page.getByPlaceholder(/password/i))
      .or(this.page.locator('input[name="password"]'));
  }

  private organizationSelectorCandidate(): Locator {
    return this.page
      .getByRole("combobox", { name: /organization/i })
      .or(this.page.getByRole("combobox", { name: /select organization/i }))
      .or(this.page.getByRole("button", { name: /select organization/i }))
      .or(this.page.getByText(/select organization/i));
  }

  private loginButton(): Locator {
    return this.page
      .getByRole("button", { name: /^log in$/i })
      .or(this.page.getByRole("button", { name: /^login$/i }))
      .or(this.page.getByRole("button", { name: /sign in/i }))
      .first();
  }

  // PUBLIC_INTERFACE
  async goto(baseUrl: string): Promise<void> {
    await this.page.goto(`${baseUrl.replace(/\/$/, "")}/login`, {
      waitUntil: "domcontentloaded",
    });
  }

  // PUBLIC_INTERFACE
  async enterEmail(email: string): Promise<void> {
    await safeFill(this.emailInput().first(), email, { timeout: 45_000 });
    await this.page.keyboard.press("Tab").catch(() => undefined);
  }

  // PUBLIC_INTERFACE
  async selectOrganization(orgName: string): Promise<void> {
    const orgSectionHint = this.organizationSelectorCandidate().first();
    await expect(orgSectionHint).toBeVisible({ timeout: 45_000 });

    const orgTriggerPreferred = this.page
      .getByText(/select organization/i)
      .first()
      .locator(
        'xpath=ancestor::*[self::div or self::section or self::form][1]//button[@role="combobox"]',
      )
      .first()
      .or(
        this.page
          .getByText(/select organization/i)
          .first()
          .locator('xpath=following::button[@role="combobox"][1]'),
      );

    const orgComboboxCandidates: Locator[] = [
      orgTriggerPreferred,
      this.page
        .locator('button[data-slot="select-trigger"][role="combobox"]')
        .first(),
      this.page.locator('button[role="combobox"]').first(),
      this.page.getByRole("combobox", { name: /organization/i }).first(),
      this.page.getByRole("combobox").first(),
    ];

    let orgTrigger: Locator | null = null;
    for (const c of orgComboboxCandidates) {
      try {
        await c.waitFor({ state: "visible", timeout: 10_000 });
        orgTrigger = c;
        break;
      } catch {
        // try next
      }
    }

    if (!orgTrigger) {
      await safeScreenshot(this.page, "projectchat_002-org-trigger-not-found");
      throw new Error(
        "Organization dropdown trigger was not found/visible after entering email.",
      );
    }

    await orgTrigger.scrollIntoViewIfNeeded().catch(() => undefined);
    await orgTrigger.click({ timeout: 30_000 });

    const listbox = this.page.getByRole("listbox").first();
    await expect(listbox).toBeVisible({ timeout: 30_000 });

    const option = listbox
      .getByRole("option", {
        name: new RegExp(`^\\s*${escapeRegexLiteral(orgName)}\\s*$`, "i"),
      })
      .first();
    await expect(option).toBeVisible({ timeout: 30_000 });
    await option.click({ timeout: 30_000 });
  }

  // PUBLIC_INTERFACE
  async enterPassword(password: string): Promise<void> {
    await safeFill(this.passwordInput().first(), password, { timeout: 45_000 });
  }

  // PUBLIC_INTERFACE
  async waitForLoginButtonEnabled(): Promise<void> {
    const loginButton = this.loginButton();
    await expect(loginButton).toBeVisible({ timeout: 45_000 });
    await expect(loginButton).toBeEnabled({ timeout: 45_000 });
  }

  // PUBLIC_INTERFACE
  async clickLogin(): Promise<void> {
    await safeClick(this.loginButton(), { timeout: 30_000 });
  }

  // PUBLIC_INTERFACE
  async diagnoseIfStuckOnLogin(): Promise<void> {
    // Mirrors the original spec diagnostics to keep the same debugging value.
    // This is called only if we detect we didn't navigate away from /login.
    // eslint-disable-next-line no-console
    console.warn(`[login-diagnostics] URL=${this.page.url()}`);
    // eslint-disable-next-line no-console
    console.warn(
      `[login-diagnostics] title=${await this.page
        .title()
        .catch(() => "(unavailable)")}`,
    );

    const loginButton = this.loginButton();
    if (await loginButton.isVisible().catch(() => false)) {
      const disabled =
        (await loginButton.isDisabled().catch(() => false)) ||
        (await loginButton.getAttribute("disabled").catch(() => null)) !==
          null ||
        (await loginButton.getAttribute("aria-disabled").catch(() => null)) ===
          "true";
      // eslint-disable-next-line no-console
      console.warn(
        `[login-diagnostics] loginButton.visible=true disabled=${disabled}`,
      );
    } else {
      // eslint-disable-next-line no-console
      console.warn("[login-diagnostics] loginButton.visible=false");
    }

    const errorLike = this.page
      .getByRole("alert")
      .or(this.page.getByRole("status"))
      .or(
        this.page.locator(
          '[data-testid*="error" i], [data-testid*="toast" i], [data-testid*="notification" i]',
        ),
      )
      .or(
        this.page.locator(
          ".error, .error-message, .alert, .alert-error, .toast, .Toastify__toast",
        ),
      )
      .or(
        this.page.getByText(
          /invalid|incorrect|failed|error|try again|unauthorized|forbidden|required|missing/i,
        ),
      );

    const errorCount = await errorLike.count().catch(() => 0);
    if (errorCount > 0) {
      for (let i = 0; i < Math.min(errorCount, 5); i++) {
        const item = errorLike.nth(i);
        if (!(await item.isVisible().catch(() => false))) continue;
        const msg = (await item.innerText().catch(() => "")).trim();
        if (msg) {
          // eslint-disable-next-line no-console
          console.warn(`[login-diagnostics] errorLike[${i}]="${msg}"`);
        }
      }
    } else {
      // eslint-disable-next-line no-console
      console.warn("[login-diagnostics] no errorLike nodes found");
    }

    const invalidFields = this.page.locator(
      'input[aria-invalid="true"], textarea[aria-invalid="true"]',
    );
    const invalidCount = await invalidFields.count().catch(() => 0);
    // eslint-disable-next-line no-console
    console.warn(`[login-diagnostics] aria-invalid fields=${invalidCount}`);

    for (let i = 0; i < Math.min(invalidCount, 5); i++) {
      const field = invalidFields.nth(i);
      const name =
        (await field.getAttribute("name").catch(() => null)) ??
        (await field.getAttribute("id").catch(() => null)) ??
        "(unknown)";
      const describedBy = await field
        .getAttribute("aria-describedby")
        .catch(() => null);
      // eslint-disable-next-line no-console
      console.warn(
        `[login-diagnostics] invalidField[${i}] nameOrId=${name} describedBy=${describedBy ?? "(none)"}`,
      );
      if (describedBy) {
        const msg = (
          await this.page.locator(`#${describedBy}`).innerText().catch(() => "")
        ).trim();
        if (msg) {
          // eslint-disable-next-line no-console
          console.warn(
            `[login-diagnostics] invalidField[${i}] describedByText="${msg}"`,
          );
        }
      }
    }

    const formText = (
      await this.page.locator("form").first().innerText().catch(() => "")
    ).trim();
    if (formText) {
      const compact = formText.replace(/\s+/g, " ").slice(0, 600);
      // eslint-disable-next-line no-console
      console.warn(
        `[login-diagnostics] formText="${compact}${formText.length > 600 ? "…" : ""}"`,
      );
    } else {
      // eslint-disable-next-line no-console
      console.warn("[login-diagnostics] formText unavailable/empty");
    }

    await safeScreenshot(this.page, "projectchat_002-login-stuck");
  }
}
