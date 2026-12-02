# ClipDeck — Repository State

**Current Phase:** Phase 2 (Upload Pipeline, Local HTTP Range 206 & Local FFmpeg Ingest CLI) — Complete, awaiting `APPROVED: Phase 2`
**Schema Version:** `0000_superb_jackpot` (14 PostgreSQL tables, Drizzle `pg-core`)
**Last Updated:** 2026-12-02

---

## Implemented Routes
- **UI (Phase 0):** `/`, `/projects/[projectId]`, `/review/[assetId]`, `/s/[token]`
- **Auth & Core API (Phase 1):** `/api/auth/[...all]`, `/api/workspaces`, `/api/projects`, `/api/projects/[projectId]/folders`, `/api/health`
- **Upload & Local Media API (Phase 2):**
  - `POST /api/uploads/init` — Quota pre-check, asset/version creation, multipart init (`partSize: 16 MiB`)
  - `POST /api/uploads/[versionId]/parts` — On-demand part signing (max 10/call, 15-min TTL)
  - `POST /api/uploads/[versionId]/complete` — Complete multipart, verify actual bytes via `HeadObject`, atomic quota update, mark `ready`
  - `POST /api/uploads/[versionId]/abort` — Abort multipart & mark `failed`
  - `PUT /api/local-storage/part` — HMAC-verified dev chunk upload returning `ETag`
  - `GET /api/local-storage/object` — HMAC-verified dev streaming with full HTTP `Range` (`206 Partial Content`)

---

## Key Files Added in Phase 2
- `src/lib/schemas/upload.ts`, `src/lib/media/mp4-probe.ts`, `src/lib/upload/multipart-client.ts`, `src/lib/upload/service.ts`
- `scripts/review-ingest.ts` — Local FFmpeg + `ffprobe` CLI producing CFR `faststart` native-aspect proxies + aspect-matched posters + `10×2` WebP sprites
- Tests: `src/lib/__tests__/mp4-probe.test.ts`, `src/db/__tests__/upload-pipeline.integration.test.ts`

---

## Pending Work
- **Phase 3:** Wire real API/DB to Review Player, `/api/media/sign`, `/api/versions/[id]/comments`, 60-min presigned URL auto-refresh, 15s visibility-aware polling, Playwright E2E suite.
- **Phase 4:** Version stacking persistence, `SHA-256` share links + guest rate limits, 30-day `Recently Deleted` GC cron, Sentry/Pino, production deploy.
