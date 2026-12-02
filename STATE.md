# ClipDeck — Repository State

**Current Phase:** Phase 3 (Assets, Signed Media, Live Comments/Annotations, URL Recovery, Polling & CLI Upload) — Complete, awaiting `APPROVED: Phase 3`
**Schema Version:** `0000_superb_jackpot` (14 PostgreSQL tables, Drizzle `pg-core`)
**Last Updated:** 2026-12-02

---

## Implemented Routes
- **UI (Phase 0):** `/`, `/projects/[projectId]`, `/review/[assetId]`, `/s/[token]`
- **Auth & Core API (Phase 1):** `/api/auth/[...all]`, `/api/workspaces`, `/api/projects`, `/api/projects/[projectId]/folders`, `/api/health`
- **Upload & Local Media API (Phase 2):** `/api/uploads/init`, `/api/uploads/[versionId]/parts`, `/complete`, `/abort`, `/api/local-storage/part`, `/api/local-storage/object`
- **Review, Media Sign & Comments API (Phase 3):**
  - `GET /api/projects/[projectId]/assets` — Filtered project grid with 2h-floored poster/sprite signed URLs & comment counts
  - `PATCH/DELETE /api/assets/[assetId]` & `POST /api/assets/[assetId]/restore` — Status/metadata update & soft-delete/restore
  - `POST /api/media/sign` — RBAC or `share_session` verified 60-min video / 2h-floored poster & sprite signing
  - `GET/POST /api/versions/[versionId]/comments` — Threaded comments + Zod SVG annotations + `updatedSince` polling + `20/10m` guest rate limit
  - `PATCH/DELETE /api/comments/[commentId]` — Resolve, edit, soft-delete

---

## Key Files Added in Phase 3
- `src/lib/review/service.ts`, `src/lib/auth/share-session.ts`, `src/lib/player/url-recovery.ts`, `src/components/hooks/useCommentPolling.ts`
- `scripts/review-ingest.ts` (`--upload` flag wired to 16 MiB multipart `/api/uploads/*`)
- Tests: `src/lib/__tests__/url-recovery.test.ts`, `src/db/__tests__/review-comments.integration.test.ts`

---

## Pending Work
- **Phase 4:** Share Link creation/revocation/password-verify endpoints (`/api/projects/[id]/share-links`, `/api/share-links/[id]`, `/api/share/[token]`, `/api/share/[token]/verify`), `/api/cron/cleanup` (abort >24h stale multipart uploads & purge >30d soft-deleted S3 objects), structured Pino JSON logging + Sentry hook, and final production build & DoD verification.
