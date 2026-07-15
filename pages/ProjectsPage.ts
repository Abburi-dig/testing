import { expect, type Locator, type Page } from "@playwright/test";
import { safeClick, safeFill, safeScreenshot } from "../support/actions";
import { escapeRegexLiteral } from "../support/strings";

export class ProjectsPage {
  constructor(private readonly page: Page) {}

  private projectsNavItem(): Locator {
    // Sidebar navigation entry. Prefer role-based selectors, then text fallback.
    return this.page
      .getByRole("link", { name: /^projects$/i })
      .or(this.page.getByRole("button", { name: /^projects$/i }))
      .or(this.page.getByText(/^projects$/i))
      .first();
  }

  private projectsHeading(): Locator {
    return this.page.getByRole("heading", { name: /projects/i }).first();
  }

  private projectSearchInput(): Locator {
    // The instruction calls it "Project Search field". We keep this flexible.
    const byLabelOrPlaceholder = this.page
      .getByRole("textbox", { name: /project search|project id|search/i })
      .or(this.page.getByPlaceholder(/project id|project search|search/i));

    const bySearchInput = this.page.locator(
      'input[type="search"], input[placeholder*="search" i], input[name*="search" i], input[id*="search" i]',
    );

    // Avoid falling back to "first textbox" (often matches chat composer / other inputs).
    // Prefer something inside main content (not sidebar/nav).
    const sidebar = this.page
      .getByRole("navigation")
      .or(this.page.locator("aside"))
      .first();

    const byMainTextbox = this.page
      .locator("main")
      .getByRole("textbox")
      .filter({ hasNot: sidebar })
      .first();

    return byLabelOrPlaceholder.or(bySearchInput).or(byMainTextbox).first();
  }

  private searchResultsRegion(): Locator {
    // Best-effort: list/table/grid region that contains results.
    return this.page
      .getByRole("region", { name: /results|projects/i })
      .or(this.page.getByRole("list"))
      .or(this.page.getByRole("table"))
      .or(
        this.page.locator('[data-testid*="result" i], [data-testid*="project" i]'),
      )
      .or(this.page.locator("main"))
      .first();
  }

  private mainContent(): Locator {
    // Prefer main content to avoid accidentally targeting sidebar buttons.
    return this.page
      .locator("main")
      .first()
      .or(this.page.getByRole("main").first())
      .or(this.page.locator("body").first());
  }

  private newButtonCandidates(): Locator[] {
    /**
     * From the user-provided HTML, the intended CTA is a <button> with visible text "New".
     * We keep multiple candidates in priority order and resolve deterministically.
     */
    const scope = this.mainContent();

    const byRoleExactScoped = scope.getByRole("button", { name: /^new$/i }).first();
    const byRoleExact = this.page.getByRole("button", { name: /^new$/i }).first();

    const byDataSlotAndExactTextScoped = scope
      .locator('button[data-slot="button"]', { hasText: /^new$/i })
      .first();
    const byDataSlotAndExactText = this.page
      .locator('button[data-slot="button"]', { hasText: /^new$/i })
      .first();

    const byButtonExactTextScoped = scope
      .locator("button", { hasText: /^new$/i })
      .first();
    const byButtonExactText = this.page.locator("button", { hasText: /^new$/i }).first();

    // Text-node fallback: find nearest clickable ancestor.
    const byText = scope.getByText(/^new$/i).first().or(this.page.getByText(/^new$/i).first());
    const buttonAncestor = byText.locator("xpath=ancestor-or-self::button[1]").first();
    const roleButtonAncestor = byText
      .locator('xpath=ancestor::*[@role="button"][1]')
      .first();

    return [
      byRoleExactScoped,
      byDataSlotAndExactTextScoped,
      byButtonExactTextScoped,
      byRoleExact,
      byDataSlotAndExactText,
      byButtonExactText,
      buttonAncestor,
      roleButtonAncestor,
      byText,
    ];
  }

  private async resolveNewButton(): Promise<Locator> {
    for (const candidate of this.newButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    // Return the most specific selector so failures are easy to debug.
    return this.newButtonCandidates()[0]!;
  }

  private startSessionButtonCandidates(): Locator[] {
    /**
     * New UI uses "Start Coding Session" (user-provided HTML shows exact button text).
     * Keep old "Start Session" fallbacks just in case tenants differ.
     */
    const scope = this.branchDialogOrSection().or(this.mainContent());

    const byStartCodingSessionExactScoped = scope
      .getByRole("button", { name: /^start coding session$/i })
      .first();
    const byStartCodingSessionScoped = scope
      .getByRole("button", { name: /start coding session/i })
      .first();
    const bySubmitHasTextScoped = scope
      .locator('button[type="submit"]', { hasText: /start coding session/i })
      .first();

    const byStartCodingSessionExact = this.page
      .getByRole("button", { name: /^start coding session$/i })
      .first();
    const byStartCodingSession = this.page
      .getByRole("button", { name: /start coding session/i })
      .first();
    const bySubmitHasText = this.page
      .locator('button[type="submit"]', { hasText: /start coding session/i })
      .first();

    // Legacy fallbacks
    const byStartSessionExact = this.page
      .getByRole("button", { name: /^start session$/i })
      .first();
    const byStartSession = this.page
      .getByRole("button", { name: /start session/i })
      .first();
    const byStart = this.page.getByRole("button", { name: /^start$/i }).first();

    return [
      byStartCodingSessionExactScoped,
      byStartCodingSessionScoped,
      bySubmitHasTextScoped,
      byStartCodingSessionExact,
      byStartCodingSession,
      bySubmitHasText,
      byStartSessionExact,
      byStartSession,
      byStart,
    ];
  }

  private async resolveStartSessionButton(): Promise<Locator> {
    for (const candidate of this.startSessionButtonCandidates()) {
      const count = await candidate.count().catch(() => 0);
      if (count > 0) return candidate;
    }
    return this.startSessionButtonCandidates()[0]!;
  }

  private branchDialogOrSection(): Locator {
    // A dialog or a page section containing branch selection.
    return this.page
      .getByRole("dialog")
      .or(
        this.page
          .getByRole("heading", { name: /branch/i })
          .locator("xpath=ancestor::*[self::section or self::div][1]"),
      )
      .or(this.page.locator('[data-testid*="branch" i]'))
      .first();
  }

  private branchCombobox(): Locator {
    // Branch selection may be a combobox (select trigger).
    const container = this.branchDialogOrSection();

    // Prefer scoping to the branch dialog/section first to avoid grabbing unrelated comboboxes.
    const scoped = container
      .locator('button[data-slot="select-trigger"][role="combobox"]')
      .first()
      .or(container.locator('button[role="combobox"]').first())
      .or(container.getByRole("combobox").first());

    return scoped
      .or(
        this.page.locator('button[data-slot="select-trigger"][role="combobox"]').first(),
      )
      .or(this.page.locator('button[role="combobox"]').first())
      .or(this.page.getByRole("combobox").first());
  }

  private workFromBranchLabel(): Locator {
    /**
     * Locator reference from user:
     * <label data-slot="label" ... for="pick-...">Work from branch</label>
     *
     * The `for="pick-<random>"` value is dynamic, so we match the label text and
     * (optionally) the pick-* prefix when present.
     */
    const container = this.branchDialogOrSection().or(this.mainContent());

    const byDataSlotAndFor = container
      .locator('label[data-slot="label"][for^="pick-"]', {
        hasText: /^work from branch$/i,
      })
      .first();

    const byDataSlot = container
      .locator('label[data-slot="label"]', { hasText: /^work from branch$/i })
      .first();

    const byText = container.getByText(/^work from branch$/i).first();

    return byDataSlotAndFor.or(byDataSlot).or(byText).first();
  }

  private workFromBranchCombobox(): Locator {
    // Prefer the combobox within the same row/section as the "Work from branch" label.
    const label = this.workFromBranchLabel();
    const row = label
      .locator('xpath=ancestor::*[self::div or self::section or self::li][1]')
      .first()
      .or(this.branchDialogOrSection())
      .or(this.mainContent());

    const scoped = row
      .locator('button[data-slot="select-trigger"][role="combobox"]')
      .first()
      .or(row.locator('button[role="combobox"]').first())
      .or(row.getByRole("combobox").first());

    return scoped.or(this.branchCombobox());
  }

  private normalizeUiText(text: string): string {
    return text.replace(/\s+/g, " ").trim();
  }

  private async getComboboxDisplayedText(trigger: Locator): Promise<string> {
    /**
     * Different tenants/versions can render the combobox value differently:
     * - visible innerText
     * - aria-valuetext / aria-label
     * - nested "value" slots
     *
     * We try multiple sources and normalize to a stable string for comparisons.
     */
    const candidates: Array<Promise<string | null>> = [
      trigger.locator('[data-slot="value"]').first().innerText().catch(() => null),
      trigger
        .locator('[data-slot*="value" i], [data-testid*="value" i]')
        .first()
        .innerText()
        .catch(() => null),
      trigger.getAttribute("aria-valuetext").catch(() => null),
      trigger.getAttribute("aria-label").catch(() => null),
      trigger.innerText().catch(() => null),
      trigger.textContent().catch(() => null),
    ];

    for (const p of candidates) {
      const v = (await p) ?? "";
      const normalized = this.normalizeUiText(v);
      if (normalized) return normalized;
    }
    return "";
  }

  private branchTextMatches(currentText: string, expectedBranch: string): boolean {
    const expected = this.normalizeUiText(expectedBranch);
    const current = this.normalizeUiText(currentText);
    if (!expected || !current) return false;

    if (
      current.localeCompare(expected, undefined, {
        sensitivity: "accent",
        usage: "search",
      }) === 0
    ) {
      return true;
    }

    // Some UIs decorate the selection, e.g. "main (default)".
    const expectedRe = new RegExp(
      `(^|\\s|\\()${escapeRegexLiteral(expected)}(\\s|\\)|$)`,
      "i",
    );
    return expectedRe.test(current);
  }

  private branchListboxCandidates(): Locator[] {
    /**
     * Branch listboxes are commonly rendered in a portal (outside the dialog subtree),
     * and not always as strict ARIA role=option nodes. We include role-based and
     * attribute-based fallbacks.
     */
    const dialog = this.branchDialogOrSection();
    return [
      // Best case: listbox is inside the branch dialog/section.
      dialog.getByRole("listbox").first(),
      dialog.locator('[data-slot="listbox"]').first(),
      // Common portal render: listbox exists at page/root level.
      this.page.getByRole("listbox").first(),
      this.page.locator('[data-slot="listbox"]').first(),
      // Generic fallback.
      this.page.locator('ul[role="listbox"], div[role="listbox"]').first(),
    ];
  }

  private async resolveBranchListbox(timeoutMs = 60_000): Promise<Locator> {
    const deadline = Date.now() + timeoutMs;
    for (const candidate of this.branchListboxCandidates()) {
      const remaining = Math.max(1_000, deadline - Date.now());
      if (remaining <= 0) break;
      try {
        await candidate.waitFor({
          state: "visible",
          timeout: Math.min(10_000, remaining),
        });
        return candidate;
      } catch {
        // try next candidate
      }
    }
    // Return the most specific candidate for easier debugging in failure output.
    return this.branchListboxCandidates()[0]!;
  }

  private async resolveBranchOptionLike(
    listbox: Locator,
    branchName: string,
  ): Promise<Locator | null> {
    const wantedExact = new RegExp(
      `^\\s*${escapeRegexLiteral(branchName)}\\s*$`,
      "i",
    );
    const wantedContains = new RegExp(escapeRegexLiteral(branchName), "i");

    const candidates: Locator[] = [
      // Standard ARIA patterns.
      listbox.getByRole("option", { name: wantedExact }).first(),
      listbox.getByRole("option", { name: wantedContains }).first(),
      // Text-based fallbacks (covers non-role list items).
      listbox.getByText(wantedExact).first(),
      listbox.getByText(wantedContains).first(),
      // NextUI-ish slot fallbacks (observed elsewhere in this suite).
      listbox
        .locator('[data-slot*="item" i], [data-slot*="option" i]')
        .filter({ hasText: wantedExact })
        .first(),
      listbox
        .locator('[data-slot*="item" i], [data-slot*="option" i]')
        .filter({ hasText: wantedContains })
        .first(),
    ];

    for (const c of candidates) {
      const count = await c.count().catch(() => 0);
      if (count > 0) return c.first();
    }

    return null;
  }

  private async clickBranchOption(optionLike: Locator): Promise<void> {
    /**
     * If we matched a text node/span inside an option row, climb to the nearest
     * clickable container (li/button/role=option/menuitem).
     */
    const clickableAncestor = optionLike
      .locator(
        'xpath=ancestor-or-self::*[self::li or self::button or @role="option" or @role="menuitem" or @role="button"][1]',
      )
      .first();

    const target =
      (await clickableAncestor.count().catch(() => 0)) > 0
        ? clickableAncestor
        : optionLike;

    await target.scrollIntoViewIfNeeded().catch(() => undefined);

    try {
      await safeClick(target, { timeout: 45_000 });
    } catch {
      // Last resort: force click (some listbox items may be overlaid or animate in).
      await target
        .click({ timeout: 45_000, force: true })
        .catch(() => undefined);
    }
  }

  private async ensureWorkFromBranchSelected(): Promise<void> {
    const label = this.workFromBranchLabel();
    const count = await label.count().catch(() => 0);
    if (count < 1) return;
    await label
      .waitFor({ state: "visible", timeout: 60_000 })
      .catch(() => undefined);
    if (!(await label.isVisible().catch(() => false))) return;

    await label.scrollIntoViewIfNeeded().catch(() => undefined);

    /**
     * IMPORTANT:
     * Clicking the label text alone is not always enough to toggle the radio state.
     * The UI typically renders:
     *   <label for="pick-...">Work from branch</label>
     * with a corresponding control:
     *   <button role="radio" id="pick-...">...</button>
     *
     * We prefer clicking the actual `role="radio"` element to ensure the dropdown becomes enabled.
     */
    const container = this.branchDialogOrSection().or(this.mainContent());
    const row = label
      .locator('xpath=ancestor::*[self::div or self::section or self::li][1]')
      .first()
      .or(container);

    const forId = await label.getAttribute("for").catch(() => null);

    const radioCandidates: Locator[] = [];
    if (forId) {
      // Most reliable: exact ID referenced by the label's "for".
      radioCandidates.push(
        this.page.locator(`button[role="radio"][id="${forId}"]`).first(),
        this.page.locator(`[role="radio"][id="${forId}"]`).first(),
        container.locator(`[role="radio"][id="${forId}"]`).first(),
      );
    }

    // Fallbacks (same row; then nearest radio button before/after the label).
    radioCandidates.push(
      row.locator('button[role="radio"]').first(),
      row.locator('[role="radio"]').first(),
      label.locator('xpath=preceding::button[@role="radio"][1]').first(),
      label.locator('xpath=following::button[@role="radio"][1]').first(),
    );

    let radio: Locator | null = null;
    for (const c of radioCandidates) {
      const n = await c.count().catch(() => 0);
      if (n > 0) {
        radio = c.first();
        break;
      }
    }

    const isChecked = async (r: Locator): Promise<boolean> => {
      const ariaChecked = await r.getAttribute("aria-checked").catch(() => null);
      if (ariaChecked === "true") return true;
      const dataState = await r.getAttribute("data-state").catch(() => null);
      if (dataState && /checked|selected|on/i.test(dataState)) return true;
      return false;
    };

    if (radio && (await radio.isVisible().catch(() => false))) {
      await radio.scrollIntoViewIfNeeded().catch(() => undefined);

      if (!(await isChecked(radio))) {
        try {
          await safeClick(radio, { timeout: 30_000 });
        } catch {
          await radio
            .click({ timeout: 30_000, force: true })
            .catch(() => undefined);
        }

        // Best-effort: confirm checked state (some builds may not reflect it consistently).
        try {
          await expect
            .poll(async () => await isChecked(radio), { timeout: 15_000 })
            .toBe(true);
        } catch {
          // proceed; downstream combobox enabled check is the practical signal we need
        }
      }
    } else {
      // Legacy fallback: click the label itself if we can't resolve the radio control.
      try {
        await safeClick(label, { timeout: 30_000 });
      } catch {
        await label.click({ timeout: 30_000 }).catch(() => undefined);
      }
    }

    // Best-effort: wait for the branch dropdown to be ready/enabled after mode switch.
    const trigger = this.workFromBranchCombobox();
    await trigger
      .waitFor({ state: "visible", timeout: 30_000 })
      .catch(() => undefined);
    try {
      await expect(trigger).toBeEnabled({ timeout: 30_000 });
    } catch {
      // don't hard-fail here; selectBranchIfProvided asserts enabled again before interacting
    }
  }

  // PUBLIC_INTERFACE
  async openFromSidebar(): Promise<void> {
    await safeClick(this.projectsNavItem(), { timeout: 60_000 });

    // We might land on a /projects route or a projects heading appears.
    await Promise.race([
      this.page.waitForURL(/projects/i, { timeout: 120_000 }).catch(() => undefined),
      this.projectsHeading()
        .waitFor({ state: "visible", timeout: 120_000 })
        .catch(() => undefined),
    ]);

    // If neither appears, at least ensure we did not bounce to login.
    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
  }

  // PUBLIC_INTERFACE
  async searchByProjectId(projectId: string): Promise<void> {
    const input = this.projectSearchInput();
    await expect(input).toBeVisible({ timeout: 60_000 });

    await input.click({ timeout: 30_000 });
    await safeFill(input, projectId, { timeout: 30_000 });

    // Many search UIs filter on input; some require Enter.
    await this.page.keyboard.press("Enter").catch(() => undefined);

    // Wait for any result row/card containing the project id to appear somewhere in the results region.
    const wanted = new RegExp(escapeRegexLiteral(projectId), "i");
    const results = this.searchResultsRegion();
    await expect(results.getByText(wanted).first()).toBeVisible({
      timeout: 120_000,
    });
  }

  // PUBLIC_INTERFACE
  async openProjectFromResults(projectId: string): Promise<void> {
    const wanted = new RegExp(escapeRegexLiteral(projectId), "i");
    const results = this.searchResultsRegion();

    // Prefer clicking a link if present, otherwise click the nearest clickable ancestor.
    const directLink = results.getByRole("link", { name: wanted }).first();
    if (await directLink.isVisible().catch(() => false)) {
      await directLink.click({ timeout: 60_000 });
    } else {
      const textNode = results.getByText(wanted).first();
      await expect(textNode).toBeVisible({ timeout: 60_000 });

      const clickableAncestor = textNode
        .locator(
          'xpath=ancestor-or-self::*[self::a or self::button or @role="link" or @role="button"][1]',
        )
        .first();
      await clickableAncestor.click({ timeout: 60_000 });
    }

    // Expect we are on a project details view (URL change or "New" visible).
    const newButton = await this.resolveNewButton();
    await Promise.race([
      this.page.waitForURL(/project|projects/i, { timeout: 120_000 }).catch(() => undefined),
      newButton.waitFor({ state: "visible", timeout: 120_000 }).catch(() => undefined),
    ]);

    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
  }

  // PUBLIC_INTERFACE
  async clickNew(): Promise<void> {
    const newButton = await this.resolveNewButton();
    await safeClick(newButton, { timeout: 90_000 });

    // Wait for the session setup UI to appear (Start Coding Session button, and possibly branch UI).
    await Promise.race([
      this.branchDialogOrSection()
        .waitFor({ state: "visible", timeout: 90_000 })
        .catch(() => undefined),
      this.branchCombobox().waitFor({ state: "visible", timeout: 90_000 }).catch(() => undefined),
      (await this.resolveStartSessionButton())
        .waitFor({ state: "visible", timeout: 90_000 })
        .catch(() => undefined),
    ]);
  }

  /**
   * Backwards-compatible alias: older flow called this "Start New Session".
   * The UI now requires clicking "New" first.
   */
  // PUBLIC_INTERFACE
  async clickStartNewSession(): Promise<void> {
    await this.clickNew();
  }

  // PUBLIC_INTERFACE
  async selectBranchIfProvided(branchName?: string): Promise<void> {
    // The branch selection page requires clicking the "Work from branch" control first.
    await this.ensureWorkFromBranchSelected();

    const name = (branchName || "").trim();
    if (!name) {
      // If the caller didn't specify a branch, we do not force any dropdown selection.
      return;
    }

    const trigger = this.workFromBranchCombobox();
    await expect(trigger).toBeVisible({ timeout: 60_000 });
    await expect(trigger).toBeEnabled({ timeout: 60_000 });
    await trigger.scrollIntoViewIfNeeded().catch(() => undefined);

    // If the desired branch is already selected, do nothing.
    const currentText = await this.getComboboxDisplayedText(trigger);
    if (this.branchTextMatches(currentText, name)) return;

    // Otherwise, open dropdown and select.
    await trigger.click({ timeout: 60_000 });

    const wantedContains = new RegExp(escapeRegexLiteral(name), "i");

    const listbox = await this.resolveBranchListbox(60_000);

    // First attempt: resolve option without any filtering.
    let optionLike = await this.resolveBranchOptionLike(listbox, name);

    // If not found, attempt filtering/typeahead (some UIs require typing to populate).
    if (!optionLike) {
      const filterBox = listbox
        .getByRole("textbox")
        .first()
        .or(listbox.locator('input[type="text"], input[type="search"]').first());

      if (await filterBox.isVisible().catch(() => false)) {
        await filterBox.click({ timeout: 10_000 }).catch(() => undefined);
        await safeFill(filterBox, name, { timeout: 30_000 });
        await this.page.waitForTimeout(150);
      } else {
        // Typeahead fallback (works for some listbox implementations).
        await this.page.keyboard.type(name, { delay: 15 }).catch(() => undefined);
        await this.page.waitForTimeout(150);
      }

      optionLike = await this.resolveBranchOptionLike(listbox, name);
    }

    if (!optionLike) {
      await safeScreenshot(this.page, "projectchat_001-branch-option-not-found");
      let optionsPreview = "";
      try {
        const texts = await listbox
          .locator(
            '[role="option"], li, [data-slot*="item" i], [data-slot*="option" i]',
          )
          .allInnerTexts();
        const compact = texts
          .map((t) => this.normalizeUiText(t))
          .filter(Boolean)
          .slice(0, 25);
        if (compact.length > 0) {
          optionsPreview = ` Visible options (sample): ${compact.join(" | ")}`;
        }
      } catch {
        // ignore
      }
      throw new Error(
        `Branch option "${name}" was not found in the branch dropdown/listbox.${optionsPreview}`,
      );
    }

    await this.clickBranchOption(optionLike);

    // Assert the trigger now reflects the chosen branch.
    await expect
      .poll(
        async () => this.normalizeUiText(await this.getComboboxDisplayedText(trigger)),
        { timeout: 30_000 },
      )
      .toMatch(wantedContains);
  }

  // PUBLIC_INTERFACE
  async clickStartSession(): Promise<void> {
    const button = await this.resolveStartSessionButton();
    await safeClick(button, { timeout: 90_000 });

    // Session creation typically navigates to workspace/studio/session.
    await Promise.race([
      this.page
        .waitForURL(/session|workspace|studio|editor/i, { timeout: 240_000 })
        .catch(() => undefined),
      button.waitFor({ state: "detached", timeout: 240_000 }).catch(() => undefined),
      this.page
        .getByText(/preparing|loading|workspace|connected|active session/i)
        .first()
        .waitFor({ state: "visible", timeout: 240_000 })
        .catch(() => undefined),
    ]);

    // Ensure we didn't bounce to login after session start.
    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });
  }
}

// Support both `import ProjectsPage from ...` and `import { ProjectsPage } from ...`.
export default ProjectsPage;
