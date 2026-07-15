import { test, expect } from "@playwright/test";
import ProjectSkillsPanel from "./ProjectSkillsPanel";

/**
 * Regression coverage for instruction-banner normalization:
 * the UI can vary by whitespace and trailing punctuation.
 */
test("ProjectSkillsPanel instruction banner normalization tolerates trailing punctuation/whitespace", async ({
  page,
}) => {
  // We only need the normalization behavior; no navigation required.
  const panel = new ProjectSkillsPanel(page) as unknown as {
    normalizeBannerText: (value: string) => string;
  };

  const expected =
    "These skills are available at the tenant level but disabled in this project context. Click Add to Project to duplicate a skill into the project scope (decoupled copy)";
  const received =
    "These skills are available at the tenant level but disabled in this project context. Click Add to Project to duplicate a skill into the project scope (decoupled copy).   ";

  expect(panel.normalizeBannerText(received)).toBe(panel.normalizeBannerText(expected));
});
