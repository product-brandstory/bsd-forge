import fs from "node:fs";
import path from "node:path";

/**
 * Bundled agent skills (MotionSites web builder, etc.).
 * Live under <repo>/skills and are copied into the Docker image.
 */

export function skillsRoot() {
  const fromEnv = process.env.FORGE_SKILLS_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.join(process.cwd(), "skills");
}

export function motionsitesSkillDir() {
  return path.join(skillsRoot(), "motionsites-web-builder");
}

function readIfExists(filePath: string, maxChars = 24_000) {
  try {
    const text = fs.readFileSync(filePath, "utf8");
    if (text.length <= maxChars) return text;
    return `${text.slice(0, maxChars)}\n\n…[truncated — open the full file on disk for the rest]`;
  } catch {
    return null;
  }
}

/**
 * Inject MotionSites web-builder guidance into the agent brief.
 * Always include for website / animation / landing / hero work; cheap enough to always attach a compact brief.
 */
export function motionsitesAgentBrief(): string {
  const dir = motionsitesSkillDir();
  const forgeGuide = readIfExists(path.join(dir, "FORGE.md"), 6_000);
  const skill = readIfExists(path.join(dir, "SKILL.md"), 14_000);
  const examplesIndex = readIfExists(path.join(dir, "examples", "INDEX.md"), 8_000);
  const techniquesIndex = readIfExists(
    path.join(dir, "references", "techniques", "INDEX.md"),
    6_000,
  );

  if (!forgeGuide && !skill) {
    return [
      "MotionSites skill pack is missing on this server.",
      `Expected directory: ${dir}`,
    ].join("\n");
  }

  return [
    "## MotionSites Web Builder skill (REQUIRED for websites / heroes / animation)",
    `Skill directory (read files with your tools): ${dir}`,
    "When the user wants a website, landing page, hero, portfolio, redesign, or motion/animation:",
    "1. Follow FORGE.md + SKILL.md workflow.",
    "2. Pick a reference from examples/INDEX.md (or MotionSites MCP if available).",
    "3. Use techniques under references/techniques/ for scroll, 3D, video, type motion, glass, etc.",
    "4. Prefer cinematic media from media/MEDIA.md or Studioroom generate when configured.",
    "5. Deliver polished static HTML by default; iterate until it looks award-level.",
    "",
    forgeGuide ? `### FORGE.md\n${forgeGuide}` : "",
    skill ? `### SKILL.md\n${skill}` : "",
    examplesIndex ? `### examples/INDEX.md\n${examplesIndex}` : "",
    techniquesIndex
      ? `### references/techniques/INDEX.md\n${techniquesIndex}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Detect if the user message is about building/animating a site. */
export function looksLikeWebBuildRequest(text: string) {
  return /\b(website|web\s*site|landing\s*page|hero|homepage|home\s*page|portfolio|animate|animation|gsap|scroll|redesign|ui|frontend|web\s*page|motionsites|cinematic)\b/i.test(
    text,
  );
}
