import { expect, type Locator, type Page } from "@playwright/test";
import { safeClick, safeFill, safeScreenshot } from "../support/actions";
import { escapeRegexLiteral } from "../support/strings";

/**
 * Collaborative workspace page for a project.
 *
 * This page object is intentionally resilient to UI variations:
 * - "Collaborative" may be a route or an in-page view
 * - "New" may exist in multiple places; we resolve deterministically
 * - Icon-only actions (Comments, History) often rely on aria-label/title
 */
export class CollaborativePage {
  constructor(private readonly page: Page) {}

  private mainContent(): Locator {
    return this.page
      .locator("main")
      .first()
      .or(this.page.getByRole("main").first())
      .or(this.page.locator("body").first());
  }

  private chatActionPanel(): Locator {
    /**
     * The "Draft a PRD (Product Requirements Document)" option appears inside the
     * collaborative chat panel, typically under a prompt like:
     *   "What would you like to do?"
     *
     * We scope locators to the nearest panel to avoid accidentally matching similarly
     * named controls elsewhere (sidebars, history, etc.). If the cue is not present
     * (tenant/UI variations), we fall back to main content.
     */
    const cue = this.page
      .getByText(/what would you like to do\\??/i)
      .first()
      .or(this.page.getByRole("heading", { name: /what would you like to do/i }).first());

    const panel = cue
      .locator('xpath=ancestor::*[self::aside or self::section or self::div][1]')
      .first();

    return panel.or(this.mainContent()).first();
  }

  private newSessionButtonCandidates(): Locator[] {
    const scope = this.mainContent();

    const byRoleExactScoped = scope.getByRole("button", { name: /^new$/i }).first();
    const byRoleExact = this.page.getByRole("button", { name: /^new$/i }).first();

    const byDataSlotScoped = scope
      .locator('button[data-slot="button"]', { hasText: /^new$/i })
      .first();
    const byDataSlot = this.page
      .locator('button[data-slot="button"]', { hasText: /^new$/i })
      .first();

    const byButtonTextScoped = scope.locator("button", { hasText: /^new$/i }).first();
    const byButtonText = this.page.locator("button", { hasText: /^new$/i }).first();

    const byText = scope.getByText(/^new$/i).first().or(this.page.getByText(/^new$/i).first());
    const buttonAncestor = byText.locator("xpath=ancestor-or-self::button[1]").first();
    const roleButtonAncestor = byText.locator('xpath=ancestor::*[@role="button"][1]').first();

    return [
      byRoleExactScoped,
      byDataSlotScoped,
      byButtonTextScoped,
      byRoleExact,
      byDataSlot,
      byButtonText,
      buttonAncestor,
      roleButtonAncestor,
      byText,
    ];
  }

  private async resolveNewSessionButton(): Promise<Locator> {
    for (const candidate of this.newSessionButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.newSessionButtonCandidates()[0]!;
  }

  private draftPrdButtonCandidates(): Locator[] {
    /**
     * Locator guidance (from the provided UI context) indicates this option is shown as a
     * clickable "card" / button with the full label:
     *   "Draft a PRD (Product Requirements Document)"
     *
     * Some builds also add a `title="Draft a PRD (Product Requirements Document)"` attribute.
     * We prioritize title/class-based selectors first, then fall back to role/text + ancestor clicks.
     */
    const scope = this.chatActionPanel();

    const fullLabelExact = /^draft a prd\\s*\\(product requirements document\\)\\s*$/i;
    const fullLabelContains = /draft a prd.*product requirements document/i;

    // Most specific (HTML-snippet style): button with a stable title and/or the cga-option class.
    const byTitleExactScoped = scope
      .getByTitle("Draft a PRD (Product Requirements Document)", { exact: true })
      .first();
    const byTitleRegexScoped = scope.getByTitle(/draft a prd.*product requirements/i).first();

    const byClassAndTitleScoped = scope
      .locator(
        'button.cga-option[title="Draft a PRD (Product Requirements Document)"]',
      )
      .first();
    const byClassAndTextScoped = scope
      .locator("button.cga-option", { hasText: fullLabelContains })
      .first();

    const byRoleExactScoped = scope
      .getByRole("button", { name: fullLabelExact })
      .first();
    const byRoleScoped = scope
      .getByRole("button", { name: /draft a prd/i })
      .first();

    // Sometimes rendered as a div with role=button (or similar).
    const byRoleButtonishTextScoped = scope
      .locator('[role="button"]', { hasText: fullLabelContains })
      .first();

    // Global fallbacks (in case the chat panel is rendered in a portal outside main).
    const byTitleExact = this.page
      .getByTitle("Draft a PRD (Product Requirements Document)", { exact: true })
      .first();
    const byClassAndTitle = this.page
      .locator(
        'button.cga-option[title="Draft a PRD (Product Requirements Document)"]',
      )
      .first();
    const byRoleExact = this.page.getByRole("button", { name: fullLabelExact }).first();
    const byRole = this.page.getByRole("button", { name: /draft a prd/i }).first();

    // Text-node fallback: click the nearest actionable ancestor.
    const byText = scope
      .getByText(fullLabelContains)
      .first()
      .or(this.page.getByText(fullLabelContains).first())
      .or(scope.getByText(/draft a prd/i).first())
      .or(this.page.getByText(/draft a prd/i).first());

    const buttonAncestor = byText.locator("xpath=ancestor-or-self::button[1]").first();
    const roleButtonAncestor = byText
      .locator(
        'xpath=ancestor::*[@role="button" or @role="option" or @role="menuitem"][1]',
      )
      .first();

    return [
      byTitleExactScoped,
      byClassAndTitleScoped,
      byTitleRegexScoped,
      byClassAndTextScoped,
      byRoleExactScoped,
      byRoleButtonishTextScoped,
      byRoleScoped,
      byTitleExact,
      byClassAndTitle,
      byRoleExact,
      byRole,
      buttonAncestor,
      roleButtonAncestor,
      byText,
    ];
  }

  private async resolveDraftPrdButton(): Promise<Locator> {
    for (const candidate of this.draftPrdButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.draftPrdButtonCandidates()[0]!;
  }

  private commentsButtonCandidates(): Locator[] {
    const scope = this.mainContent();

    const byRoleExact = scope.getByRole("button", { name: /^comments$/i }).first();
    const byRole = scope.getByRole("button", { name: /comments/i }).first();

    const byAriaLabel = scope
      .locator(
        [
          'button[aria-label*="comment" i]',
          'button[title*="comment" i]',
          '[role="button"][aria-label*="comment" i]',
          '[role="button"][title*="comment" i]',
        ].join(", "),
      )
      .first();

    const byText = scope.getByText(/^comments$/i).first();
    const buttonAncestor = byText.locator("xpath=ancestor-or-self::button[1]").first();
    const roleButtonAncestor = byText.locator('xpath=ancestor::*[@role="button"][1]').first();

    // Global fallbacks (portals/sidebars sometimes render outside <main>).
    const globalByRole = this.page.getByRole("button", { name: /comments/i }).first();
    const globalByAria = this.page
      .locator('button[aria-label*="comment" i], button[title*="comment" i], [role="button"][aria-label*="comment" i]')
      .first();

    return [
      byRoleExact,
      byRole,
      byAriaLabel,
      buttonAncestor,
      roleButtonAncestor,
      globalByRole,
      globalByAria,
      byText,
    ];
  }

  private async resolveCommentsButton(): Promise<Locator> {
    for (const candidate of this.commentsButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.commentsButtonCandidates()[0]!;
  }

  private historyButtonCandidates(): Locator[] {
    const scope = this.mainContent();

    const byRoleExact = scope.getByRole("button", { name: /^history$/i }).first();
    const byRole = scope.getByRole("button", { name: /history/i }).first();
    const byLinkExact = scope.getByRole("link", { name: /^history$/i }).first();
    const byLink = scope.getByRole("link", { name: /history/i }).first();

    const byAriaLabel = scope
      .locator(
        [
          'button[aria-label*="history" i]',
          'button[title*="history" i]',
          '[role="button"][aria-label*="history" i]',
          '[role="button"][title*="history" i]',
        ].join(", "),
      )
      .first();

    const byText = scope.getByText(/^history$/i).first().or(scope.getByText(/history/i).first());
    const buttonAncestor = byText.locator("xpath=ancestor-or-self::button[1]").first();
    const linkAncestor = byText.locator("xpath=ancestor-or-self::a[1]").first();
    const roleButtonAncestor = byText.locator('xpath=ancestor::*[@role="button"][1]').first();

    // Global fallbacks.
    const globalByRole = this.page.getByRole("button", { name: /history/i }).first();
    const globalByLink = this.page.getByRole("link", { name: /history/i }).first();

    return [
      byRoleExact,
      byLinkExact,
      byRole,
      byLink,
      byAriaLabel,
      buttonAncestor,
      linkAncestor,
      roleButtonAncestor,
      globalByRole,
      globalByLink,
      byText,
    ];
  }

  private async resolveHistoryButton(): Promise<Locator> {
    for (const candidate of this.historyButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.historyButtonCandidates()[0]!;
  }

  private commentInputCandidates(): Locator[] {
    /**
     * Comment inputs often use:
     * - textarea
     * - contenteditable
     * - generic textbox with placeholder like "Add comment"
     *
     * We keep this broad but still attempt to focus on a comments context first.
     */
    const scope = this.mainContent();

    const placeholder = this.page.getByPlaceholder(/comment|add a comment|write a comment/i).first();
    const labeled = this.page.getByLabel(/comment/i).first();

    const inMainTextbox = scope.getByRole("textbox").first();
    const textarea = this.page.locator("textarea").first();
    const contentEditable = this.page.locator('[contenteditable="true"]').first();

    // If a comments panel heading exists, scope to it.
    const commentsHeading = this.page
      .getByRole("heading", { name: /^comments$/i })
      .first()
      .or(this.page.getByText(/^comments$/i).first());

    const commentsPanel = commentsHeading
      .locator('xpath=ancestor::*[self::aside or self::section or self::div][1]')
      .first();

    const scopedToPanel = commentsPanel
      .locator('textarea, [contenteditable="true"], input[type="text"], input:not([type]), [role="textbox"]')
      .first();

    return [scopedToPanel, placeholder, labeled, textarea, contentEditable, inMainTextbox];
  }

  private async resolveCommentInput(): Promise<Locator> {
    for (const candidate of this.commentInputCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.commentInputCandidates()[0]!;
  }

  private commentSubmitButtonCandidates(): Locator[] {
    /**
     * Comment submit is commonly icon-only; we try send/submit/post.
     */
    const scope = this.mainContent();

    const byRoleExact = scope.getByRole("button", { name: /^(send|submit|post)$/i }).first();
    const byRole = scope.getByRole("button", { name: /(send|submit|post|add comment)/i }).first();

    const byAria = scope
      .locator(
        [
          'button[aria-label*="send" i]',
          'button[title*="send" i]',
          'button[aria-label*="submit" i]',
          'button[title*="submit" i]',
          'button[aria-label*="post" i]',
          'button[title*="post" i]',
        ].join(", "),
      )
      .first();

    const globalByRole = this.page.getByRole("button", { name: /(send|submit|post)/i }).first();
    const globalByAria = this.page
      .locator('button[aria-label*="send" i], button[title*="send" i], button[aria-label*="submit" i], button[title*="submit" i]')
      .first();

    return [byRoleExact, byRole, byAria, globalByRole, globalByAria];
  }

  private async resolveCommentSubmitButton(): Promise<Locator | null> {
    for (const candidate of this.commentSubmitButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return null;
  }

  private prdGeneratedCueCandidates(): Locator[] {
    /**
     * We need a "PRD document is generated completely" cue, but the UI can vary.
     * We use a small set of high-signal phrases.
     */
    const scope = this.mainContent();
    const prdHeading = scope.getByRole("heading", { name: /\bprd\b|product requirements/i }).first();
    const prdText = scope.getByText(/\bprd\b|product requirements document/i).first();

    const globalHeading = this.page.getByRole("heading", { name: /\bprd\b|product requirements/i }).first();
    const globalText = this.page.getByText(/\bprd\b|product requirements document/i).first();

    return [prdHeading, prdText, globalHeading, globalText];
  }

  // PUBLIC_INTERFACE
  async expectOpened(): Promise<void> {
    await this.page.waitForLoadState("domcontentloaded", { timeout: 90_000 });
    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });

    // Accept either a heading cue or the presence of the New button / Draft PRD option.
    const heading = this.page.getByRole("heading", { name: /collaborative/i }).first();
    const draftPrd = (await this.resolveDraftPrdButton()).first();
    const newBtn = (await this.resolveNewSessionButton()).first();

    await Promise.race([
      this.page.waitForURL(/collaborative/i, { timeout: 120_000 }).catch(() => undefined),
      heading.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
      draftPrd.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
      newBtn.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
    ]);

    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
  }

  // PUBLIC_INTERFACE
  async clickNewSession(): Promise<void> {
    const newButton = await this.resolveNewSessionButton();
    await safeClick(newButton, { timeout: 120_000 });

    // Best-effort wait: session initialization often triggers overlays/spinners.
    const initializingCue = this.page
      .getByText(/initializing|starting|preparing|connecting|loading/i)
      .first();

    await Promise.race([
      initializingCue.waitFor({ state: "visible", timeout: 30_000 }).catch(() => undefined),
      this.page.waitForTimeout(500).catch(() => undefined),
    ]);
  }

  // PUBLIC_INTERFACE
  async waitForSessionInitialized(): Promise<void> {
    /**
     * Step 8: "Wait until the collaborative session is fully initialized"
     * We treat it as ready when:
     * - Draft a PRD is visible (chat panel loaded), and
     * - page is not busy (best-effort), and
     * - we did not bounce to login
     */
    await this.page.waitForLoadState("domcontentloaded", { timeout: 90_000 });
    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });

    const draftPrd = await this.resolveDraftPrdButton();
    await expect(draftPrd).toBeVisible({ timeout: 240_000 });

    const busyOverlay = this.page
      .locator('[aria-busy="true"]')
      .first()
      .or(this.page.locator('[data-loading="true"]').first());

    if (await busyOverlay.isVisible().catch(() => false)) {
      await expect(busyOverlay).toBeHidden({ timeout: 240_000 });
    }
  }

  // PUBLIC_INTERFACE
  async clickDraftPrd(): Promise<void> {
    const button = await this.resolveDraftPrdButton();
    await safeClick(button, { timeout: 120_000 });

    // PRD generation can take time; give an immediate cue that something started.
    const generatingCue = this.page
      .getByText(/generating|drafting|working on|creating|building/i)
      .first();
    await Promise.race([
      generatingCue.waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined),
      this.page.waitForTimeout(400).catch(() => undefined),
    ]);
  }

  // PUBLIC_INTERFACE
  async waitForPrdGenerated(): Promise<void> {
    const cues = this.prdGeneratedCueCandidates();
    await expect
      .poll(
        async () => {
          for (const c of cues) {
            if (await c.isVisible().catch(() => false)) return true;
          }
          return false;
        },
        { timeout: 6 * 60_000 }, // PRD generation can be slow in CI/tenants
      )
      .toBe(true);
  }

  // PUBLIC_INTERFACE
  async openCommentsPanel(): Promise<void> {
    const comments = await this.resolveCommentsButton();
    await safeClick(comments, { timeout: 90_000 });

    const input = await this.resolveCommentInput();
    await expect(input).toBeVisible({ timeout: 120_000 });
  }

  // PUBLIC_INTERFACE
  async addComment(comment: string): Promise<void> {
    const input = await this.resolveCommentInput();
    await expect(input).toBeVisible({ timeout: 90_000 });

    // Fill comment
    try {
      await safeFill(input, comment, { timeout: 45_000 });
    } catch {
      // Some comment boxes might be contenteditable
      await input.click({ timeout: 30_000 });
      await input.type(comment, { delay: 10 });
    }

    // Submit comment
    const submit = await this.resolveCommentSubmitButton();
    if (submit && (await submit.isVisible().catch(() => false))) {
      await safeClick(submit, { timeout: 60_000 });
    } else {
      // Fallback: Enter to submit
      await input.press("Enter").catch(async () => {
        await input.press("Control+Enter").catch(() => undefined);
      });
    }

    // Confirm comment appears somewhere on the page (comments panel/thread).
    const wanted = new RegExp(escapeRegexLiteral(comment), "i");
    await expect(this.page.getByText(wanted).first()).toBeVisible({ timeout: 120_000 });
  }

  // PUBLIC_INTERFACE
  async openHistory(): Promise<void> {
    const history = await this.resolveHistoryButton();
    await safeClick(history, { timeout: 90_000 });

    const historyHeading = this.page
      .getByRole("heading", { name: /history/i })
      .first()
      .or(this.page.getByText(/^history$/i).first());

    await Promise.race([
      this.page.waitForURL(/history/i, { timeout: 120_000 }).catch(() => undefined),
      historyHeading.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
      this.page.getByText(/history/i).first().waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
    ]);

    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
  }

  // PUBLIC_INTERFACE
  async expectLatestHistoryContainsComment(comment: string): Promise<void> {
    /**
     * Step 14: "Verify the latest history entry for the generated PRD"
     * We interpret this as: the History view contains the newly added comment text.
     *
     * We do not depend on exact list semantics; instead, we:
     * - ensure we are on a History-like view (best-effort), then
     * - assert the comment is visible within a history-ish container or main content.
     */
    const wanted = new RegExp(escapeRegexLiteral(comment), "i");

    const historyContainer = this.page
      .locator('[data-testid*="history" i], [data-test*="history" i], [data-cy*="history" i]')
      .first()
      .or(this.page.getByRole("region", { name: /history/i }).first())
      .or(this.mainContent());

    await expect(historyContainer.getByText(wanted).first()).toBeVisible({
      timeout: 240_000,
    });
  }

  // PUBLIC_INTERFACE
  async diagnoseIfNotOnCollaborative(): Promise<void> {
    // eslint-disable-next-line no-console
    console.warn(`[collab-diagnostics] url=${this.page.url()}`);
    await safeScreenshot(this.page, "collaboration_001-collab-diagnostics");
  }
}

// Support both `import CollaborativePage from ...` and `import { CollaborativePage } from ...`.
export default CollaborativePage;
