# Bundled skills

## motionsites-web-builder
- Source: https://github.com/Motionsites-AI/claude-skill
- Path: `skills/motionsites-web-builder/`
- Purpose: award-level cinematic websites, heroes, animation techniques, media shelf
- License: skill instructions MIT; example prompts/media © MotionSites (see LICENSE)

Refresh from upstream:
```bash
git clone --depth 1 git@github.com:Motionsites-AI/claude-skill.git /tmp/ms-skill
rm -rf skills/motionsites-web-builder
cp -R /tmp/ms-skill/plugins/motionsites-web-builder/skills/motionsites-web-builder skills/motionsites-web-builder
cp /tmp/ms-skill/LICENSE skills/motionsites-web-builder/LICENSE
```

## india-landing-guardrails
- Path: `skills/india-landing-guardrails/`
- Purpose: India-first multi-vertical CRO / page-type / SEO-AEO-GEO / FAQ guidance for bulk landings
- Usage in Forge: **reference only** — agents consult DIGEST + selective GUARDRAIL sections; not a rigid template
- Files: `FORGE.md`, `DIGEST.md`, `GUARDRAIL.md`
