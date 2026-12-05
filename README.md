# AIUB Notes

A note-sharing platform for **AIUB (American International University-Bangladesh)** students — upload, browse, preview and download course notes with role-based access, real-time notifications and cloud file storage.

![Node](https://img.shields.io/badge/Node.js-%E2%89%A520-brightgreen?logo=node.js)
![Express](https://img.shields.io/badge/Express-4-black?logo=express)
![Database](https://img.shields.io/badge/DB-Postgres%20%7C%20MySQL%20%7C%20SQLite-blue)
![Storage](https://img.shields.io/badge/Files-Cloudinary-orange?logo=cloudinary)
![Deploy](https://img.shields.io/badge/Deploy-Render%20%2B%20Neon-46e3b7?logo=render)

## Features

**Roles & authentication**
- Two roles with separate panels: **Admin** (upload, manage users, manage courses) and **Student** (browse, search, download)
- Session-based login with bcrypt password hashing
- Optional email flows: student self-registration with email verification, forgot/reset password (needs SMTP, see [EMAIL_SETUP.md](EMAIL_SETUP.md))

**Notes & files**
- PDF/DOC/DOCX upload up to 25 MB (`MAX_UPLOAD_MB` configurable)
- Inline browser preview and one-click download
- Search and filter notes by subject, semester and topic
- **Cloudinary cloud storage** — files survive restarts on free hosts; automatic **local-disk fallback** if the cloud upload fails so notes are never lost

**Courses & notifications**
- Course catalog with registration/unregistration for students
- Real-time notifications pushed over **Socket.io**
- Admin dashboard with stats (5-minute cache), user blocking/deletion and admin management

**Operations**
- First-boot **auto-seed**: on an empty database the app creates default accounts and demo courses automatically
- Health check endpoint (`/api/health`) for Render/uptime monitors
- Helmet, API rate limiting, gzip compression, connection-pool tuning, retry logic for flaky cloud DB connections

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Node.js >= 20, Express 4 |
| ORM | Sequelize 6 |
| Databases | PostgreSQL (Neon), MySQL, SQLite |
| Real-time | Socket.io 4 |
| File storage | Cloudinary (raw files) with local-disk fallback |
| Email | Nodemailer (Gmail SMTP by default) |
| Frontend | Vanilla HTML/CSS/JS (glassmorphism UI) |
| Security | Helmet, express-rate-limit, bcrypt, express-session |

## Deploy to Render (free) + Neon Postgres (free)

The repo includes a [render.yaml](render.yaml) Blueprint. Render's own free Postgres expires after 30 days, so use [Neon](https://neon.tech) for the database:

1. Create a free Postgres on [neon.tech](https://neon.tech) and copy the connection string (`postgres://...?sslmode=require`).
2. Push this repo to your GitHub, then on [render.com](https://render.com): **New → Blueprint** → pick the repo. Render reads `render.yaml` automatically.
3. Set the two required secrets when prompted:
   - `DATABASE_URL` — your Neon connection string
   - `CLOUDINARY_URL` — `cloudinary://<api_key>:<api_secret>@<cloud_name>` from the Cloudinary dashboard
   - `SESSION_SECRET` is generated automatically. `EMAIL_*` is optional (skipping it disables email registration/reset, not the app).
4. Deploy. On first boot the app syncs tables and **auto-seeds** default accounts + demo courses.

> **Cloudinary gotcha:** new Cloudinary accounts block PDF/ZIP delivery by default. In the Cloudinary console go to **Settings → Security → allow "PDF and ZIP files delivery"**, otherwise uploaded notes return `401` when previewed/downloaded.

Full walkthrough: [RENDER_DEPLOY.md](RENDER_DEPLOY.md).

## Run locally

### Prerequisites
- Node.js 20+
- One of: nothing (SQLite, zero setup), a local MySQL, or a `DATABASE_URL` from any hosted Postgres

### 1. Install and configure

```bash
git clone https://github.com/superraihan/AIUB-NOTES.git
cd AIUB-NOTES
npm install
```

Create a `.env` in the project root. **Easiest option — SQLite (no database server needed):**

```env
PORT=3005
NODE_ENV=development
SESSION_SECRET=change-me-to-a-long-random-string
DB_DIALECT=sqlite
```

**Or local MySQL:**

```env
PORT=3005
NODE_ENV=development
SESSION_SECRET=change-me-to-a-long-random-string
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=online_notes_system
DB_DIALECT=mysql
```

**Or a hosted Postgres (Neon/Supabase/Render):** just set `DATABASE_URL=postgres://...?sslmode=require` — the dialect is detected from the URL. Tables are created automatically on first run.

### 2. Start

```bash
npm run dev        # node --watch, auto-restarts on changes
# or
npm start
```

Open http://localhost:3005 — health check at http://localhost:3005/api/health.

### Default accounts (auto-seeded on an empty database)

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `admin123` |
| Student | `student` | `student123` |

**Change these immediately** (Admin panel or `POST /api/change-password` after login) — especially before deploying publicly.

### Other scripts

```bash
npm run seed      # manual seed script (also runs automatically on first boot)
npm run backup    # snapshot the database (MySQL)
```

## Environment variables

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `PORT` | no | `3005` | HTTP port (Render sets this itself) |
| `NODE_ENV` | no | — | `production` disables SQL logging |
| `SESSION_SECRET` | **yes** | — | Signs session cookies — use a long random string |
| `DATABASE_URL` | no | — | Full connection URL (`postgres://`, `mysql://`, `sqlite://`); dialect auto-detected |
| `DB_DIALECT` | no | `mysql` | Force dialect when not using `DATABASE_URL` (`sqlite` = zero-setup local dev) |
| `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME` | no | localhost/3306/root/—/`online_notes_system` | Part-by-part DB config (MySQL mode) |
| `DB_SSL` | no | on for URL mode | Set `false` to disable SSL on non-SQLite URL connections |
| `DB_POOL_MAX` / `DB_POOL_MIN` | no | 5 / 1 (URL mode) | Connection pool tuning |
| `CLOUDINARY_URL` | recommended | — | `cloudinary://key:secret@cloud_name`; without it files are stored on local disk |
| `MAX_UPLOAD_MB` | no | `25` | Upload size limit |
| `EMAIL_HOST` / `EMAIL_PORT` / `EMAIL_USER` / `EMAIL_PASS` | no | smtp.gmail.com / 587 | SMTP for verification & password-reset emails (Gmail App Password) |
| `EMAIL_FROM` | no | `EMAIL_USER` | From-address for outgoing email |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX_REQUESTS` | no | 900000 / 100 | API rate limiting |

## API overview

All routes are prefixed with `/api`. Auth is session-cookie based.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/login` | public | Log in |
| GET | `/logout` | public | Log out |
| GET | `/me` | public | Current session user |
| POST | `/register/init` → `/verify` → `/complete` | public | Self-registration with email verification (needs SMTP) |
| POST | `/forgot-password` → `/reset-password` | public | Password reset via email (needs SMTP) |
| POST | `/change-password` | logged in | Change own password |
| GET | `/notes` | logged in | List/search notes |
| POST | `/notes` | admin | Upload note (multipart field `file`) |
| PUT | `/notes/:id` | admin | Update note (optionally replace file) |
| DELETE | `/notes/:id` | admin | Delete note (removes DB row + cloud asset) |
| GET | `/notes/file/:id` | logged in | Stream file; `?download=1` forces attachment download |
| GET | `/courses` | logged in | List courses |
| POST | `/courses` | admin | Create course |
| DELETE | `/courses/:id` | admin | Delete course |
| POST | `/courses/:id/register` | logged in | Register for a course |
| POST | `/courses/:id/unregister` | logged in | Unregister |
| GET | `/notifications` | logged in | List notifications |
| POST | `/notifications/read-all` | logged in | Mark all as read |
| POST | `/notifications/:id/read` | logged in | Mark one as read |
| GET | `/users` | admin | List students |
| POST | `/users/:id/block` | admin | Block/unblock a student |
| DELETE | `/users/:id` | admin | Delete a student |
| GET | `/admins` / DELETE `/admins/:id` | admin | Manage admins |
| POST | `/create-admin` | admin | Create another admin |
| GET | `/stats` | admin | Dashboard statistics (cached 5 min) |
| POST | `/email-test` | admin | Verify SMTP config: `{"to":"you@gmail.com"}` |
| GET | `/health` | public | Health check (DB + storage status) |

## Project structure

```
├── server.js              # Entry point: middleware, Socket.io, DB sync, first-boot seed
├── render.yaml            # Render Blueprint (one-click deploy)
├── seed-database.js       # Manual seed script
├── public/                # Frontend (login, register, glassmorphism UI, Socket.io client)
├── protected/             # Auth-gated dashboards (admin.html, student.html)
├── src/
│   ├── config/            # Sequelize config (URL or part-by-part), Winston logger
│   ├── controllers/       # Auth, Notes, Courses, Users, Notifications, Health
│   ├── models/            # User, Course, Enrollment, Note, Notification
│   ├── routes/api.js      # All REST endpoints + role middleware
│   ├── services/          # Email (Nodemailer)
│   └── utils/             # Cloudinary storage, multer config
├── uploads/               # Local file fallback (gitignored)
├── scripts/               # DB backup & maintenance
└── tools/                 # One-off admin utilities
```

## Security notes

- Passwords are bcrypt-hashed; sessions are HTTP-only cookies (secure behind Render's TLS proxy).
- Change the seeded admin/student passwords before going public, or delete the student demo account.
- Never commit `.env` — it is gitignored. Rotate any credential that has been pasted into chats or tickets.
- Uploaded filenames are sanitized; Cloudinary objects are stored under `aiub-notes/` with generated IDs, not original names.

## Documentation

- [RENDER_DEPLOY.md](RENDER_DEPLOY.md) — step-by-step production deploy (Render + Neon + Cloudinary)
- [EMAIL_SETUP.md](EMAIL_SETUP.md) — Gmail App Password SMTP setup for registration/reset emails
- [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) — models, relations and indexes
- [DATABASE_OPTIMIZATION.md](DATABASE_OPTIMIZATION.md) — pooling, caching and query tuning
- [MYSQL_SETUP_GUIDE.md](MYSQL_SETUP_GUIDE.md) — local MySQL setup

## License

MIT
