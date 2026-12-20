# Playing Cards — Score Tracker

A real-time score tracker for card games, built around the house variant of Least Count ([rules](docs/LEAST_COUNT.md)).

## Features

- Matches with live round-by-round scoring, tiebreakers, DNF handling and late joiners
- Card picker with automatic round scoring for Least Count
- Live leaderboard, podium and score charts per match
- Skill ratings updated after every round, with a ± uncertainty, global and friends leaderboards, streaks and milestones
- Friends, match invites, share links and join requests
- In-app notifications and web push
- Installable PWA with offline fallback, dark mode

## Tech Stack

Next.js 14 (App Router) · TypeScript · MongoDB · React Query · Zustand · Tailwind CSS · Zod · Highcharts · Cloudinary · Vitest

## Getting Started

### Prerequisites

- Node.js ≥ 22.15 (`.nvmrc` pins 24, run `nvm use`)
- A MongoDB instance (Atlas or local)
- A Cloudinary account for profile pictures
- VAPID keys for web push (`npx web-push generate-vapid-keys`)

### Setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>.

### Environment Variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Auth token signing secret (32+ chars) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Profile picture storage |
| `APP_ADMIN_EMAILS` | Comma-separated account emails allowed to add players directly into matches. Defaults to `maddalaharshvardhan@gmail.com` when unset |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web push |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` / `npm run start` | Production build and serve |
| `npm test` | Run unit tests |
| `npm run lint` | Lint |
| `npm run db:backfill-stats` | Rebuild player stats from all matches |
| `npm run db:notifications-ttl` | Backfill notification expiry |

### Behind a corporate VPN

If database requests fail with `self-signed certificate in certificate chain`, a proxy is re-signing TLS with an internal root CA that Node doesn't trust by default. The npm scripts already handle this: `scripts/with-corp-ca.cjs` starts Next with `node --use-system-ca` so Node trusts the OS certificate store. It is harmless off-VPN. On Node < 22.15, set `NODE_EXTRA_CA_CERTS=/path/to/root-ca.pem` instead.

## Project Structure

```text
src/
├── app/            Pages and API routes (api/ mirrors the URL)
├── components/     UI grouped by feature
├── lib/
│   ├── domain/     Pure, unit-tested game logic
│   ├── stats/      Stats and standings persistence
│   ├── db/         MongoDB client, collections, indexes
│   ├── queries/    React Query hooks
│   └── ...         auth, api helpers, notifications, push
└── types/          Shared client types
scripts/            DB maintenance scripts
docs/               Game rules
```

## Deployment

Runs on the home server (see [Home server](#home-server)). Vercel still serves the app until the switch; set the environment variables above in its project settings.

## Home server

The app runs as one container on the home server (`noddy`, Linux with Docker), behind the existing Cloudflare Tunnel at https://playing-cards.my-finances.site. MongoDB stays on Atlas. `compose.yml` publishes only `127.0.0.1:3100`, and the container joins the external `home` network so the tunnel connector can reach `http://playing-cards:3000`.

First run:

1. Clone the repo to `~/PlayingCards`.
2. On the Mac, run `npx vercel env pull .env.production`, then `scp` it to the server as `~/PlayingCards/.env`. Keep the variable names and values; `compose.yml` already sets `NODE_ENV`, `PORT` and an empty `VERCEL`, so the values pulled from Vercel cannot switch those on or off. No variable holds the public URL: the app reads the host from each request.
3. Run `./cards up`. It refuses to run with local edits to tracked files, fast-forwards the checkout, builds the image, starts the container and waits for the health check (`GET /api/health`).
4. Run `./cards install-cron`. It installs a systemd user timer that calls `/api/cron/game-time` every day at 16:00 UTC with `CRON_SECRET` from `.env`. Run `sudo loginctl enable-linger $USER` once so the timer fires without a login session.
5. In Cloudflare, add the public hostname `playing-cards.my-finances.site` to the tunnel, pointing at `http://playing-cards:3000`. It needs no Access policy: the app has its own login.
6. If MongoDB Atlas Network Access is not `0.0.0.0/0`, add the server's public IP.

Things to know at the switch:

- Users must log in again on the new domain. Cookies are per domain.
- Push subscriptions and installed PWAs are per domain, so each device has to install the app again and allow notifications there.

Day to day: `./cards up` to deploy, `./cards logs`, `./cards status`, `./cards down`. The web push public key is inlined at build time, so change `NEXT_PUBLIC_VAPID_PUBLIC_KEY` only together with a `./cards up`.

## License

MIT
