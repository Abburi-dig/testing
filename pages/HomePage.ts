import { expect, type Locator, type Page } from "@playwright/test";
import { safeScreenshot } from "../support/actions";
import { escapeRegexLiteral } from "../support/strings";

export class HomePage {
  constructor(private readonly page: Page) {}

  private codingSessionWorkspaceCue(): Locator {
    /**
     * Strong signal that the coding session workspace has opened (and we are not merely
     * on a page that happens to have a global chat composer).
     *
     * The iframe variant is based on observed UI in this suite. Text fallbacks are for
     * tenants that render the editor differently.
     */
    const codeEditorIframe = this.page
      .locator('iframe[title="Code Editor"]')
      .first()
      .or(this.page.locator('iframe[title*="code editor" i]').first());

    const workspaceTextCue = this.page
      .getByText(/active session|connected|workspace|terminal|code editor/i)
      .first();

    return codeEditorIframe.or(workspaceTextCue).first();
  }

  private async readComposerText(box: Locator): Promise<string> {
    /**
     * Best-effort reader for different input implementations:
     * - <textarea>/<input>: use inputValue()
     * - contenteditable/other: use innerText()
     */
    try {
      return await box.inputValue();
    } catch {
      return await box.innerText().catch(() => "");
    }
  }

  private chatSendButtonCandidates(): Locator {
    /**
     * In the coding session UI (per screenshot), the chat composer send control is often an icon-only
     * button (sometimes type="submit") with aria-label/title containing "send".
     */
    return this.page
      .getByRole("button", { name: /^(send|submit)$/i })
      .or(this.page.getByRole("button", { name: /send/i }))
      .or(
        this.page.locator(
          [
            'button[aria-label*="send" i]',
            'button[title*="send" i]',
            'button[type="submit"][aria-label*="send" i]',
            'button[type="submit"][title*="send" i]',
            'button[type="submit"]:has(svg)',
          ].join(", "),
        ),
      );
  }

  private chatPromptInput(): Locator {
    const textarea = this.page.locator("textarea");
    const input = this.page.locator('input[type="text"], input:not([type])');
    const contentEditable = this.page.locator('[contenteditable="true"]');
    const roleTextbox = this.page.getByRole("textbox");

    const inputLike = textarea.or(input).or(contentEditable).or(roleTextbox);

    /**
     * IMPORTANT:
     * The session chat composer can live in a left-side panel (often rendered as an <aside>).
     * The older heuristic excluded all <aside> nodes, which can accidentally exclude the
     * in-session chat input entirely. We now exclude only explicit navigation sidebars.
     */
    const navSidebar = this.page
      .getByRole("navigation")
      .or(this.page.locator('[data-testid*="sidebar" i]'))
      .or(this.page.locator('[data-testid*="nav" i]'))
      .first();

    const nonNavInputLike = inputLike.filter({ hasNot: navSidebar });

    // Prefer a composer input within a form that contains a "send" button (works in session + home).
    const formComposer = this.page
      .locator("form")
      .filter({ has: this.chatSendButtonCandidates() })
      .locator(
        'textarea, [contenteditable="true"], input[type="text"], input:not([type]), [role="textbox"]',
      )
      .first();

    const placeholderComposer = this.page.getByPlaceholder(
      /(send|message|prompt|chat|ask|type)/i,
    );

    const labeledInputLike = this.page
      .getByLabel(/(prompt|message|chat)/i)
      .filter({ has: inputLike })
      .or(
        this.page
          .getByPlaceholder(/(prompt|message|chat|ask)/i)
          .filter({ has: inputLike }),
      )
      .filter({ hasNot: this.page.getByRole("button") });

    return formComposer
      .or(placeholderComposer)
      .or(labeledInputLike)
      .or(nonNavInputLike)
      .or(inputLike)
      .first();
  }

  // PUBLIC_INTERFACE
  async waitForReady(): Promise<void> {
    await this.page.waitForLoadState("domcontentloaded", { timeout: 90_000 });

    const sidebarNav = this.page
      .getByRole("navigation")
      .or(this.page.locator('[data-testid*="sidebar" i]'))
      .or(this.page.locator("aside"))
      .first();

    const newChatCta = this.page
      .getByRole("button", { name: /new chat/i })
      .or(this.page.getByRole("link", { name: /new chat/i }))
      .or(this.page.getByText(/new chat/i))
      .first();

    const chatBox = this.chatPromptInput().first();
    const workspaceCue = this.page
      .getByText(/workspace|studio|active session|connected|code editor/i)
      .first()
      .or(this.page.locator('iframe[title="Code Editor"]').first());

    await Promise.race([
      chatBox.waitFor({ state: "visible", timeout: 240_000 }).catch(
        () => undefined,
      ),
      Promise.all([
        sidebarNav.waitFor({ state: "visible", timeout: 240_000 }),
        newChatCta.waitFor({ state: "visible", timeout: 240_000 }),
      ]).catch(() => undefined),
      workspaceCue.waitFor({ state: "visible", timeout: 240_000 }).catch(
        () => undefined,
      ),
      this.page
        .waitForURL((url) => !/\/login/i.test(url.toString()), {
          timeout: 240_000,
        })
        .catch(() => undefined),
    ]);

    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });

    const chatVisible = await chatBox.isVisible().catch(() => false);
    const sidebarVisible = await sidebarNav.isVisible().catch(() => false);
    const newChatVisible = await newChatCta.isVisible().catch(() => false);
    const workspaceVisible = await workspaceCue.isVisible().catch(() => false);

    if (!chatVisible && !(sidebarVisible && newChatVisible) && !workspaceVisible) {
      await safeScreenshot(this.page, "projectchat_002-home-not-ready");
      throw new Error(
        `Post-login/workspace UI not detected. chatVisible=${chatVisible} sidebarVisible=${sidebarVisible} newChatVisible=${newChatVisible} workspaceVisible=${workspaceVisible} url=${this.page.url()}`,
      );
    }

    await expect(chatBox).toBeVisible({ timeout: 120_000 });
  }

  // PUBLIC_INTERFACE
  async waitForCodingSessionReady(): Promise<void> {
    /**
     * Wait for the coding-session workspace to be present before interacting with the
     * in-session chat composer.
     *
     * Why: the app can render a global chat input even before the session workspace/editor
     * finishes opening, causing tests to "pass" without actually submitting the prompt in-session.
     */
    await this.page.waitForLoadState("domcontentloaded", { timeout: 90_000 });
    await expect(this.page).not.toHaveURL(/\/login/i, { timeout: 60_000 });

    const workspaceCue = this.codingSessionWorkspaceCue();
    try {
      await expect(workspaceCue).toBeVisible({ timeout: 240_000 });
    } catch (e) {
      await safeScreenshot(this.page, "projectchat_001-session-workspace-not-detected");
      throw e;
    }

    // Clear common session-init overlays that can block typing/clicking.
    const sessionStatusOverlay = this.page
      .getByText(
        /preparing container|optimizing your workspace|initializing|starting session/i,
      )
      .first();
    if (await sessionStatusOverlay.isVisible().catch(() => false)) {
      await expect(sessionStatusOverlay).toBeHidden({ timeout: 240_000 });
    }

    const busyOverlay = this.page
      .locator('[aria-busy="true"]')
      .first()
      .or(this.page.locator('[data-loading="true"]').first());
    if (await busyOverlay.isVisible().catch(() => false)) {
      await expect(busyOverlay).toBeHidden({ timeout: 240_000 });
    }

    const chatBox = this.chatPromptInput().first();
    await expect(chatBox).toBeVisible({ timeout: 120_000 });
  }

  // PUBLIC_INTERFACE
  async submitPrompt(prompt: string): Promise<void> {
    const box = this.chatPromptInput();

    await expect(box).toBeVisible({ timeout: 60_000 });

    // Session startup can show overlays while the workspace initializes; wait them out before typing.
    const sessionStatusOverlay = this.page
      .getByText(
        /preparing container|optimizing your workspace|initializing|starting session/i,
      )
      .first();
    if (await sessionStatusOverlay.isVisible().catch(() => false)) {
      await expect(sessionStatusOverlay).toBeHidden({ timeout: 240_000 });
    }

    const busyOverlay = this.page
      .locator('[aria-busy="true"]')
      .first()
      .or(this.page.locator('[data-loading="true"]').first());
    if (await busyOverlay.isVisible().catch(() => false)) {
      await expect(busyOverlay).toBeHidden({ timeout: 240_000 });
    }

    await box.click({ timeout: 30_000 });

    try {
      await box.fill(prompt, { timeout: 30_000 });
    } catch {
      await box.type(prompt, { delay: 10 });
    }

    const sendButton = this.chatSendButtonCandidates().first();
    if ((await sendButton.count().catch(() => 0)) > 0) {
      if (await sendButton.isVisible().catch(() => false)) {
        await sendButton.scrollIntoViewIfNeeded().catch(() => undefined);
        await sendButton.click({ timeout: 30_000 }).catch(async () => {
          await sendButton.click({ timeout: 30_000, force: true });
        });
        // fallthrough to post-send confirmation
      } else {
        // Fallback: attempt to send via keyboard.
        try {
          await box.press("Enter");
        } catch {
          // Some editors/composers may require Ctrl+Enter.
          await box.press("Control+Enter").catch(() => undefined);
        }
      }
    } else {
      // Fallback: attempt to send via keyboard.
      try {
        await box.press("Enter");
      } catch {
        // Some editors/composers may require Ctrl+Enter.
        await box.press("Control+Enter").catch(() => undefined);
      }
    }

    /**
     * Best-effort confirmation so the test doesn't finish immediately after "click send"
     * while the UI ignored the submission.
     *
     * We consider it "submitted" if:
     * - the composer no longer contains the full prompt text, OR
     * - we can see a snippet of the prompt echoed somewhere in the UI (chat history).
     */
    const promptTrimmed = (prompt ?? "").trim();
    const snippet = promptTrimmed.slice(0, 24);
    if (promptTrimmed) {
      await expect
        .poll(
          async () => {
            const current = (await this.readComposerText(box)).trim();
            const echoVisible =
              snippet.length > 0
                ? await this.page
                    .getByText(new RegExp(escapeRegexLiteral(snippet), "i"))
                    .first()
                    .isVisible()
                    .catch(() => false)
                : false;
            return current !== promptTrimmed || echoVisible;
          },
          { timeout: 60_000 },
        )
        .toBe(true);
    }
  }
}

// Support both `import HomePage from ...` and `import { HomePage } from ...`.
export default HomePage;
