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

export function indiaGuardrailsDir() {
  return path.join(skillsRoot(), "india-landing-guardrails");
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
 * Only when the user explicitly opts in (see looksLikeMotionsitesOptIn).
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
    "## MotionSites Web Builder skill (OPT-IN — user asked for MotionSites)",
    `Skill directory (read files with your tools): ${dir}`,
    "The user explicitly asked to use MotionSites. Follow that craft for this request:",
    "1. Follow FORGE.md + SKILL.md workflow.",
    "2. Pick a reference from examples/INDEX.md (or MotionSites MCP if available).",
    "3. Use techniques under references/techniques/ for scroll, 3D, video, type motion, glass, etc.",
    "4. Prefer cinematic media from media/MEDIA.md (or CSS/SVG). Do NOT call Studioroom generate unless the user explicitly asks for Studioroom / AI image generation.",
    "5. Deliver polished static HTML by default; iterate until it looks award-level.",
    "Do not use MotionSites on later turns unless the user asks for it again.",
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

/**
 * India CRO / SEO-AEO / FAQ guardrails — REFERENCE ONLY.
 * Agents should consult DIGEST + selective GUARDRAIL sections; not enforce every rule.
 */
export function indiaGuardrailsBrief(): string {
  const dir = indiaGuardrailsDir();
  const forgeGuide = readIfExists(path.join(dir, "FORGE.md"), 4_000);
  const digest = readIfExists(path.join(dir, "DIGEST.md"), 10_000);

  if (!forgeGuide && !digest) {
    return [
      "India landing guardrails pack is missing on this server.",
      `Expected directory: ${dir}`,
    ].join("\n");
  }

  return [
    "## India landing / CRO / SEO-AEO / FAQ guardrails (REFERENCE — do not rigidly enforce)",
    `Guardrails directory: ${dir}`,
    "Use when writing bulk landing pages, India-market sites, service pages, FAQs, or SEO/AEO copy.",
    "Read FORGE.md + DIGEST.md first. Open GUARDRAIL.md only for relevant sections (page type, vertical, FAQ, spam safety).",
    "Adapt to the brand brief and design. Prefer useful conversion + information gain over keyword stuffing or thin scaled pages.",
    "Never fabricate proof, rankings, or AI-citation guarantees.",
    "",
    forgeGuide ? `### FORGE.md\n${forgeGuide}` : "",
    digest ? `### DIGEST.md (partial)\n${digest}` : "",
    `Full document: ${path.join(dir, "GUARDRAIL.md")}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Explicit MotionSites opt-in only.
 * Examples that match: "use motionsites", "with MotionSites", "motionsites skill",
 * "build a parallax site using motionsites".
 * Does NOT match plain "website", "landing page", "replicate", "animate" alone.
 */
export function looksLikeMotionsitesOptIn(text: string) {
  const t = (text || "").trim();
  if (!t) return false;
  return (
    /\bmotion\s*sites?\b/i.test(t) ||
    /\buse\s+motionsites\b/i.test(t) ||
    /\bwith\s+motionsites\b/i.test(t) ||
    /\bmotionsites\s+skill\b/i.test(t)
  );
}

/** @deprecated Prefer looksLikeMotionsitesOptIn — kept for any external callers. */
export function looksLikeWebBuildRequest(text: string) {
  return looksLikeMotionsitesOptIn(text);
}

/**
 * AI image generation request (Studioroom via Forge).
 * Matches explicit Studioroom mentions AND plain "generate N images" asks.
 * Does NOT match "add an image from unsplash" / "use this photo".
 */
export function looksLikeStudioroomOptIn(text: string) {
  const t = (text || "").trim();
  if (!t) return false;
  if (
    /\bunsplash\b/i.test(t) ||
    /\bstock\s+photo\b/i.test(t) ||
    /\bfrom\s+(?:my|this|the)\s+(?:file|attachment|upload|photo|image)\b/i.test(t)
  ) {
    return false;
  }
  return (
    /#image\b/i.test(t) ||
    /\bstudio\s*rooms?\b/i.test(t) ||
    /\buse\s+studioroom\b/i.test(t) ||
    /\bwith\s+studioroom\b/i.test(t) ||
    /\bstudioroom\s+(?:generat|image|hero|asset)/i.test(t) ||
    /\bgenerat(?:e|ing)\s+(?:\d+\s+)?(?:an?\s+)?(?:ai\s+)?images?\b/i.test(t) ||
    /\b(?:ai|generated)\s+images?\s+for\b/i.test(t) ||
    /\bimages?\s+(?:as\s+)?well\b/i.test(t) ||
    /\bcreate\s+(?:\d+\s+)?(?:ai\s+)?images?\b/i.test(t)
  );
}

/** Detect India-market / content-governance style requests. */
export function looksLikeContentGuardrailRequest(text: string) {
  return /\b(landing\s*page|bulk|seo|aeo|geo|faq|cro|india|vertical|service\s*page|copy|content|tone\.?md|design\.?md)\b/i.test(
    text,
  );
}
