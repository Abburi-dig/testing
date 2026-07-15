import { expect, type Locator, type Page } from "@playwright/test";
import { safeClick, safeScreenshot } from "../support/actions";

/**
 * Project details page (after selecting a project from Projects search results).
 *
 * This page typically contains navigation/actions for different project areas like
 * "Collaborative", "Blueprint", etc.
 */
export class ProjectDetailsPage {
  constructor(private readonly page: Page) {}

  private mainContent(): Locator {
    return this.page
      .locator("main")
      .first()
      .or(this.page.getByRole("main").first())
      .or(this.page.locator("body").first());
  }

  private collaborativeButtonCandidates(): Locator[] {
    const scope = this.mainContent();

    const byRoleButtonExactScoped = scope
      .getByRole("button", { name: /^collaborative$/i })
      .first();
    const byRoleLinkExactScoped = scope
      .getByRole("link", { name: /^collaborative$/i })
      .first();

    const byRoleButtonScoped = scope
      .getByRole("button", { name: /collaborative/i })
      .first();
    const byRoleLinkScoped = scope.getByRole("link", { name: /collaborative/i }).first();

    const byRoleButtonExact = this.page
      .getByRole("button", { name: /^collaborative$/i })
      .first();
    const byRoleLinkExact = this.page.getByRole("link", { name: /^collaborative$/i }).first();

    const byRoleButton = this.page.getByRole("button", { name: /collaborative/i }).first();
    const byRoleLink = this.page.getByRole("link", { name: /collaborative/i }).first();

    // Text-node fallbacks: climb to a clickable ancestor.
    const byText = scope.getByText(/^collaborative$/i).first().or(this.page.getByText(/^collaborative$/i).first());
    const buttonAncestor = byText.locator("xpath=ancestor-or-self::button[1]").first();
    const linkAncestor = byText.locator("xpath=ancestor-or-self::a[1]").first();
    const roleButtonAncestor = byText.locator('xpath=ancestor::*[@role="button"][1]').first();
    const roleLinkAncestor = byText.locator('xpath=ancestor::*[@role="link"][1]').first();

    return [
      byRoleButtonExactScoped,
      byRoleLinkExactScoped,
      byRoleButtonScoped,
      byRoleLinkScoped,
      byRoleButtonExact,
      byRoleLinkExact,
      byRoleButton,
      byRoleLink,
      buttonAncestor,
      linkAncestor,
      roleButtonAncestor,
      roleLinkAncestor,
      byText,
    ];
  }

  private async resolveCollaborativeButton(): Promise<Locator> {
    for (const candidate of this.collaborativeButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.collaborativeButtonCandidates()[0]!;
  }

  // PUBLIC_INTERFACE
  async openCollaborative(): Promise<void> {
    /**
     * Click "Collaborative" and wait for an obvious cue that we navigated/switch views.
     * We intentionally keep the cue flexible because tenants/builds can render the
     * Collaborative area either as:
     * - a separate route (/collaborative), OR
     * - an in-page tab/section.
     */
    const collaborative = await this.resolveCollaborativeButton();

    await safeClick(collaborative, { timeout: 90_000 });

    const collaborativeHeading = this.page
      .getByRole("heading", { name: /collaborative/i })
      .first()
      .or(this.page.getByText(/^collaborative$/i).first());

    const draftPrdCue = this.page.getByRole("button", { name: /draft a prd/i }).first();

    await Promise.race([
      this.page.waitForURL(/collaborative/i, { timeout: 120_000 }).catch(() => undefined),
      collaborativeHeading.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
      draftPrdCue.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
    ]);

    // Ensure we didn't bounce back to login.
    try {
      await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
    } catch (e) {
      await safeScreenshot(this.page, "collaboration_001-open-collaborative-bounced-login");
      throw e;
    }
  }
}

// Support both `import ProjectDetailsPage from ...` and `import { ProjectDetailsPage } from ...`.
export default ProjectDetailsPage;
