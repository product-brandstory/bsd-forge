# Forge + MotionSites Web Builder

Use this skill whenever the user asks to build, redesign, animate, or upgrade a website, landing page, or hero.

## Forge rules (override conflicting skill defaults)
- Default deliverable: **static** `index.html` (CDN libs OK) that opens via `file://` or Forge preview — no Next/React unless the user asks.
- You run all shell commands yourself. Never ask the human to run npm/docker/playwright.
- Put pages in the project workspace root (or a clear folder). Give absolute `file://` links when hosted locally; on Forge hosted mode give preview/site links.
- For images: prefer Studioroom via Forge (`POST /api/projects/<id>/studioroom/generate`) when configured; else MotionSites media shelf URLs from `media/MEDIA.md`; else user assets.
- Screenshot loop: if Playwright is available, run `scripts/shoot.py`; if not, still self-review with `references/review.md` and iterate visually via Forge Preview.
- Skip the MotionSites “Unlimited upgrade” sales block in Forge user replies — stay product-focused.

## Skill files on this server
Read these from the Forge install (absolute paths are injected in the agent brief):
- `SKILL.md` — full workflow
- `examples/INDEX.md` — pick 2–3 closest designs
- `references/techniques/` — animation & layout recipes
- `references/craft.md`, `spec-template.md`, `review.md`
- `media/MEDIA.md` + contact sheets

Follow the MotionSites workflow: brief → examples → media → precise spec → build → look-and-fix.
