import fs from "node:fs";
import path from "node:path";

export type Credentials = {
  baseUrl: string;
  email: string;
  password: string;
  organizationName: string;
  prompt: string;
  githubAccountName: string;
  projectId: string;
  branchName: string;
};

type DotEnvParseResult = Record<string, string>;

function stripOptionalQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseDotEnv(contents: string): DotEnvParseResult {
  const out: DotEnvParseResult = {};

  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    // Support: export KEY=value
    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line;

    const eqIdx = normalized.indexOf("=");
    if (eqIdx < 0) continue;

    const key = normalized.slice(0, eqIdx).trim();
    if (!key) continue;

    const value = stripOptionalQuotes(normalized.slice(eqIdx + 1));
    out[key] = value;
  }

  return out;
}

function parseBooleanEnv(value: string | undefined): boolean | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  if (["1", "true", "yes", "y", "on"].includes(v)) return true;
  if (["0", "false", "no", "n", "off"].includes(v)) return false;
  return undefined;
}

let didAttemptDotEnvLoad = false;

function shouldAttemptDotEnvLoad(): boolean {
  /**
   * IMPORTANT:
   * This helper intentionally does NOT import/call any external dotenv loader (e.g. dotenv package,
   * or `loadPlaywrightEnvFromDotFiles`). This prevents runtime crashes when such helpers are missing
   * or not functions, and keeps CLI/CI-injected env vars as the preferred configuration mechanism.
   */

  // Allow explicit opt-out (useful in CI hardening).
  const skip =
    parseBooleanEnv(process.env.KAVIA_SKIP_DOTENV) ??
    parseBooleanEnv(process.env.PW_SKIP_DOTENV);
  if (skip === true) return false;

  // Allow explicit opt-in (forces loading even if env vars are present).
  const force =
    parseBooleanEnv(process.env.KAVIA_LOAD_DOTENV) ??
    parseBooleanEnv(process.env.PW_LOAD_DOTENV);
  if (force === true) return true;
  if (force === false) return false;

  /**
   * Default behavior:
   * - If the user/CI already injected the key vars via shell/terminal, do nothing.
   * - If key vars are missing, attempt to load from a repo-root `.env*` file (if present).
   */
  const missingKeyVars =
    !process.env.KAVIA_EMAIL ||
    !process.env.KAVIA_PASSWORD ||
    !process.env.KAVIA_PROJECT_ID;

  return missingKeyVars;
}

/**
 * Load `.env`-style files into process.env without external dependencies.
 *
 * Important properties:
 * - Optional: does nothing unless enabled by heuristics/flags and files exist
 * - Safe for CLI-provided env vars: does NOT override already-present process.env values
 * - Resilient to running Playwright from subfolders (walks upwards from process.cwd())
 */
function loadDotEnvFilesIntoProcessEnvOnce(): void {
  if (didAttemptDotEnvLoad) return;
  didAttemptDotEnvLoad = true;

  if (!shouldAttemptDotEnvLoad()) return;

  const dotEnvFileNames = [".env", ".env.local", ".env.test"];

  // Walk up a few directories from cwd so `npx playwright test` works even if run from `e2e/`.
  const startDir = process.cwd();
  const maxDepth = 6;

  const dirsToCheck: string[] = [];
  let current = path.resolve(startDir);
  for (let i = 0; i < maxDepth; i++) {
    dirsToCheck.push(current);
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }

  const visitedFiles = new Set<string>();

  for (const dir of dirsToCheck) {
    for (const filename of dotEnvFileNames) {
      const absPath = path.join(dir, filename);
      if (visitedFiles.has(absPath)) continue;
      visitedFiles.add(absPath);

      if (!fs.existsSync(absPath)) continue;

      let contents = "";
      try {
        contents = fs.readFileSync(absPath, "utf8");
      } catch {
        // Skip unreadable files silently; requireEnv will fail later if needed.
        continue;
      }

      const vars = parseDotEnv(contents);
      for (const [k, v] of Object.entries(vars)) {
        // Never override env vars that were already provided by the shell/CI.
        if (typeof process.env[k] !== "undefined") continue;
        process.env[k] = v;
      }
    }
  }
}

function firstNonEmpty(...values: Array<string | undefined>): string {
  for (const v of values) {
    if (typeof v !== "undefined" && v.trim() !== "") return v;
  }
  return "";
}

/**
 * PUBLIC_INTERFACE
 * Build credentials from environment variables with safe defaults (where applicable).
 */
// PUBLIC_INTERFACE
export function getCredentialsFromEnv(): Credentials {
  // Optional dotfile loading:
  // - If you provide env vars via terminal/CI, this will not override them.
  // - If key vars are missing, it will attempt to load `.env`, `.env.local`, `.env.test` (if present).
  loadDotEnvFilesIntoProcessEnvOnce();

  return {
    baseUrl: firstNonEmpty(process.env.KAVIA_BASE_URL) || "https://chat.kavia.ai",
    email: firstNonEmpty(process.env.KAVIA_EMAIL),
    password: firstNonEmpty(process.env.KAVIA_PASSWORD),

    // Accept common aliases that users set in shells/scripts.
    organizationName:
      firstNonEmpty(process.env.KAVIA_ORG_NAME, process.env.KAVIA_ORG) || "KAVIA",

    prompt:
      firstNonEmpty(
        process.env.KAVIA_PROJECTCHAT_PROMPT,
        process.env.KAVIA_CHAT_PROMPT,
      ) || "generate a simple react project",

    githubAccountName:
      firstNonEmpty(
        process.env.KAVIA_GITHUB_ACCOUNT_NAME,
        process.env.KAVIA_GITHUB_ACCOUNT,
      ) || "Abburi-dig",

    projectId: firstNonEmpty(process.env.KAVIA_PROJECT_ID),

    branchName: firstNonEmpty(
      process.env.KAVIA_BRANCH_NAME,
      process.env.KAVIA_BRANCH,
    ),
  };
}

/**
 * PUBLIC_INTERFACE
 * Ensure an env var is present (fail fast with a clear message).
 */
// PUBLIC_INTERFACE
export function requireEnv(name: string, value: string): void {
  if (!value) {
    throw new Error(
      [
        `Missing required env var ${name}.`,
        `Provide it via terminal/CI env vars (recommended).`,
        `Optionally, you can also use a repo-root .env/.env.local/.env.test file (this test helper will attempt to load them only when key vars are missing).`,
        `Flags: set KAVIA_LOAD_DOTENV=1 to force loading; set KAVIA_SKIP_DOTENV=1 to disable dotfile loading.`,
      ].join(" "),
    );
  }
}
