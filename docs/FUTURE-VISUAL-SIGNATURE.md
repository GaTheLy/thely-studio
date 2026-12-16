# Future Concept: Multimodal Voice & Visual Signature (Deferred Sprint 6)

**Status:** Deferred (documented for future revisit — not required for v1)  
**Date:** 2026-12-16

---

## 1. Problem Statement

TheLy already learns how a creator **writes and speaks** via:
- Explicit voice rules & reference documents (`Settings › Content › Voice`)
- Automatic `Before → After` edit-diff capture (`voice_examples` SQLite table, Sprint 4)

However, TheLy does not yet know how a creator's videos **look and cut** (camera framing, B-roll rhythm, on-screen text style, lighting, and editing pace). As a result, AI-generated Visual directions and Shot lists can default to generic filming suggestions.

---

## 2. Features That Would Benefit

1. **Two-Column Scripts (`Script` tab — Visual column):** Match the creator's actual visual language (e.g., *"Overhead desk shot, punch-in 110% on hook, 2-word bold caption"*) instead of generic B-roll placeholders.
2. **Shot Lists (`Shot list` tab):** Only propose camera setups and B-roll beats the creator actually uses.
3. **Thumbnail / Cover Concepts (`Publish kit` tab):** Match the creator's visual aesthetic and framing style.

---

## 3. Proposed Technical Design (When Re-Activated)

### Option A — 80/20 Lightweight Version (Zero Dependencies)
- Add an optional `visualStyle?: string` (or structured fields: `framing`, `brollPacing`, `textOverlays`, `lighting`, `editing`) to `BrandVoice` in `src/domain/types.ts`.
- Expose an editable **Visual & filming style** card in `Settings › Content › Voice`.
- Inject into `electron/main/agent/context.ts` **only on video `piece:*` threads** (~100–150 tokens; zero cost on Ideas, Board, or Articles).

### Option B — Full Multimodal Keyframe Extraction
- Allow creators to pick 1–3 of their own finished local `.mp4`/`.mov` exports inside `Settings › Content › Voice`.
- Extract 6–8 resized JPEG keyframes (e.g. 512px wide) locally via `ffmpeg` (`electron/main/media/keyframes.ts`) and clean up temp files immediately.
- Send keyframes (~1,500 tokens total) to the active vision-capable model (Claude, OpenAI, or Gemini) to extract editable `VisualStyle` rules.
- **Distribution note:** Shipping this to non-technical Mac users requires either bundling a static `ffmpeg` binary (~70MB in the `.dmg`) or gracefully falling back to Option A when `ffmpeg` is not installed.

---

## 4. Why Deferred

- Only benefits video creators who rely on AI-generated visual directions and shot lists (zero impact on Ideas, Board, Calendar, Articles, or Research).
- Bundling `ffmpeg` adds packaging weight and support surface for a modest gain over a simple manual style box.
- Higher-leverage next steps: dedicated **Analytics / Profile Audit Dashboard** (visualizing audited YouTube/TikTok/Instagram profiles and historical `social_metric_snapshots`), end-to-end polish, and Mac `.dmg` packaging.
