# ClipDeck — Repository State

**Current Phase:** Phase 4 (Share Links, Brute-Force Protection, Daily Cleanup Cron, Observability & V1 Launch) — Complete, awaiting `APPROVED: Phase 4`
**Design System:** Studio Slate + Cobalt (`src/app/globals.css` — canvas `#16181f`, sidebar `#1d202a`, surface `#242836`, media well `#0b0d12`, Cobalt CTA `#2563eb` / `#ffffff`, Sky-Ice accent `#38bdf8`)
**Schema Version:** `0000_superb_jackpot` (14 PostgreSQL tables, Drizzle `pg-core`)
**Last Updated:** 2026-12-02

---

## Implemented Routes (Complete V1 Surface)
- **UI:** `/`, `/projects/[projectId]`, `/review/[assetId]`, `/s/[token]`
- **Auth & Core:** `/api/auth/[...all]`, `/api/workspaces`, `/api/projects`, `/api/projects/[projectId]/folders`, `/api/health`
- **Uploads & Local Media:** `/api/uploads/init`, `/api/uploads/[versionId]/parts`, `/complete`, `/abort`, `/api/local-storage/part`, `/api/local-storage/object`
- **Review & Comments:** `/api/projects/[projectId]/assets`, `/api/assets/[assetId]`, `/api/assets/[assetId]/restore`, `/api/media/sign`, `/api/versions/[versionId]/comments`, `/api/comments/[commentId]`
- **Share Links & Cleanup Cron:**
  - `GET/POST /api/projects/[projectId]/share-links` — List & create share links (`SHA-256` token hash + `scrypt` password)
  - `DELETE /api/share-links/[linkId]` — Instant revocation (`revoked_at = now()`)
  - `GET /api/share/[token]` & `POST /api/share/[token]/verify` — Guest metadata & rate-limited (`5/15m` → `429`) password gate minting `HttpOnly` `clipdeck_share_session` cookie
  - `POST /api/cron/cleanup` — `CRON_SECRET`-protected daily job (`vercel.json` `0 3 * * *`) aborting >24h stale uploads and purging >30d soft-deleted assets & S3 objects

---

## Post-V1 (V1.5 Roadmap)
- Side-by-Side Version Compare & Wipe Mode, Audio Waveforms, Smart Collections, Live SSE/WebSockets, Automated Playwright CI, Neon + Backblaze B2/R2 live cloud deploy.
