# ClipDeck — Open-Source Frame.io Alternative

**Frame-accurate cloud video review & client approval studio you can self-host for \$0.**

Upload 9:16 Reels or 16:9 Masters to your own storage (Google Drive, Cloudflare R2, S3, or Local Disk), draw directly on any frame, collect timecoded feedback with photo & PDF attachments, and share password-protected client review links — with zero per-seat markup.

---

## Key Features

- **Frame-Accurate Review Player:** SMPTE timecode, `J/K/L` transport shuttle, `,`/`.` single-frame stepping, freehand/arrow/box frame annotations, zoom, and safe-zone / rule-of-thirds guides.
- **Fast 720p Proxies & 60-Frame Hover-Scrubbing:** Background FFmpeg pipeline automatically generates lightweight faststart 720p H.264 proxies (`-movflags +faststart`, 1s GOP) and `10×6` WebP scrub sprite sheets, backed by an LRU local SSD cache.
- **Timecoded Comments + Photo & PDF Attachments:** Pin notes to exact frames, reply in threads, react with emoji, resolve items, and attach up to 5 MB visual references (inline lightbox) or PDF scripts.
- **Password-Protected Client Share Links:** Share review rooms with optional passwords, expiry dates, download toggles, and zero client account sign-up.
- **Version Stacking & Status Workflows:** Track `Needs Review`, `In Progress`, `Revisions`, and `Approved` across `v1 / v2` cuts, with folders, bulk actions, and Recently Deleted recovery (permanent delete purges cloud files cleanly).
- **Bring Your Own Storage:**
  - `STORAGE_PROVIDER=gdrive` — Use your own Google Drive (e.g. 1 TB personal/workspace Drive)
  - `STORAGE_PROVIDER=s3` — Cloudflare R2 (10 GB free, \$0 egress) or any S3-compatible bucket
  - `STORAGE_PROVIDER=local` — Local disk storage for single-server setups

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Radix UI
- **Database & Auth:** PostgreSQL + Drizzle ORM + Better Auth
- **Media Pipeline:** FFmpeg (720p faststart proxy + 60-frame WebP sprites) + Web Canvas poster capture

---

## Quick Start (Local Development)

```bash
git clone https://github.com/<your-username>/clipdeck.git
cd clipdeck
npm install
cp .env.example .env.local
```

1. Start PostgreSQL (e.g. `docker compose up -d` or use a free [Neon](https://neon.tech) database).
2. Fill in `DATABASE_URL`, `BETTER_AUTH_SECRET`, `SHARE_SESSION_SECRET`, and your `STORAGE_PROVIDER` settings in `.env.local`.
3. Push the schema and start:

```bash
npx drizzle-kit push
npm run dev
```

Open `http://localhost:3000`.

---

## Deploy with Docker (Render / Railway / VPS)

ClipDeck ships with a production [`Dockerfile`](./Dockerfile) (Node 20 + `ffmpeg` pre-installed) and [`docker-entrypoint.sh`](./docker-entrypoint.sh) that automatically syncs your Postgres schema on boot.

### Deploy Free on Render + Neon
1. Create a free Postgres database at [neon.tech](https://neon.tech) and copy `DATABASE_URL`.
2. Create a new **Web Service** on [render.com](https://render.com) connected to your GitHub repo with Runtime set to **Docker**.
3. Set your environment variables (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `SHARE_SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`, `STORAGE_PROVIDER`, and storage credentials).
4. Click **Deploy Web Service**.

---

## License

MIT — see [`LICENSE`](./LICENSE).
