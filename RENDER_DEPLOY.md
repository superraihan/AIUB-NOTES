# Deploy AIUB Notes on Render (FREE) — Step-by-Step Guide

Yes, this website can go live on Render's **free plan**. This guide gets you a
public URL like `https://aiub-notes.onrender.com` in about 15 minutes.

---

## 1. Know the free-tier rules first (no surprises)

| Limit | What it means for AIUB Notes |
|---|---|
| **Sleeps after 15 min idle** | First visitor after a pause waits ~30–60 s (cold start). Fix: UptimeRobot pings your URL every 10 min (free). |
| **750 free hours/month** | Enough for one service running all month. |
| **No persistent disk** | Files written to `uploads/` are lost on restart/redeploy. Uploads need Cloudinary/S3 (later) or a paid disk. |
| **Render's own free Postgres expires after 30 days** | Don't use it for real data — use **Neon** (free, never expires) as below. |
| WebSockets (live notifications) | Work fine on the free plan. |

---

## 2. Create the database on Neon (free, does not expire)

1. Go to <https://neon.tech> → sign up (GitHub login works).
2. **Create project** → name it `aiub-notes`.
3. Open the **Dashboard → Connection Details** and copy the connection string. It looks like:
   ```
   postgres://user:password@ep-cool-name-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```
4. Keep this string — you will paste it in two places (Render + seeding).

---

## 3. Seed the database (run once from your computer)

From the project folder, run the seed script against Neon:

```bash
DATABASE_URL="postgres://...?sslmode=require" node seed-database.js
```

This creates the tables and the default accounts:

- Admin: `admin` / `admin123` (change the password after first login!)
- Student: `student` / `student123`

---

## 4. Deploy on Render

1. Go to <https://dashboard.render.com> → **New → Web Service**.
2. **Connect** your GitHub repo `superraihan/AIUB-NOTES`.
3. Settings (blueprint users: most are filled from `render.yaml`):
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
   - **Instance Type**: Free
4. **Environment variables** (add one by one):

   | Key | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | your Neon connection string from step 2 |
   | `SESSION_SECRET` | any long random string |
   | `EMAIL_HOST` | `smtp.gmail.com` |
   | `EMAIL_PORT` | `587` |
   | `EMAIL_USER` | your Gmail address |
   | `EMAIL_PASS` | your 16-character Gmail App Password (see EMAIL_SETUP.md) |

5. Click **Create Web Service** → wait for the build (~2–3 min).
6. Your site is live at `https://<your-service>.onrender.com`.

---

## 5. Verify the deployment

- Health: `https://<your-service>.onrender.com/api/health` → `{"status":"ok",...}`
- Register a real account → the verification code must arrive **by email**
  (in production the on-screen dev-code fallback is disabled).
- Log in as admin → upload a test note → open it from the student account.

---

## 6. Keep it awake (optional, free)

Create a free account at <https://uptimerobot.com>, add an HTTP monitor
pinging `https://<your-service>.onrender.com/api/health` every 10 minutes.
The service will no longer sleep, so visitors never see the cold start.

---

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| Build fails: `Cannot find module` | Make sure `package.json` is committed; Render runs `npm install` automatically. |
| Start fails: `ECONNREFUSED` / auth error | `DATABASE_URL` missing or mistyped. Check Render → Events/Logs. |
| Verification email never arrives | `EMAIL_*` vars missing, or Gmail blocks the login → use an App Password, not your normal password. |
| 502 after long idle | That's the cold start; the next request wakes it (or use UptimeRobot). |
| Preview/download returns 502 `File source unavailable` | Cloudinary blocks PDF & ZIP delivery on new accounts. Settings → Security → allow "PDF and ZIP files delivery" → Save. |
| Uploaded note disappears later | You skipped Cloudinary — see section 1.1. |

### 7.1 Persistent uploads with Cloudinary (free, 25 GB) — recommended

The free Render plan wipes the disk on every restart, so uploaded notes vanish.
Fix: store files in **Cloudinary** (free plan, no expiry on files). The app
auto-detects it — no code changes needed:

1. Sign up at <https://cloudinary.com> (free).
2. Open <https://console.cloudinary.com> → **Dashboard**. The home page
   shows three values under your product environment:
   - **Cloud name** — a short ID like `dxxxxxxxxx` (this is the one people
     miss: `cloudinary.com` itself is just the website, NOT your cloud name)
   - **API Key** — a 15-digit number
   - **API Secret** — click the eye to reveal
   Build your URL by combining them:
   `cloudinary://<API_KEY>:<API_SECRET>@<CLOUD_NAME>`
   Example: `cloudinary://864367487571712:d3UT...@dxkms3b2t`
3. **Enable PDF & ZIP delivery** (one-time, required): Cloudinary blocks PDF
   delivery on NEW accounts by default, so PDF previews would fail with
   `401 deny or ACL failure`. Go to **Settings (gear icon) → Security →
   "PDF and ZIP files delivery" → Allow delivery of PDF and ZIP files → Save**.
4. In Render → your service → **Environment** → add:
   - `CLOUDINARY_URL` = the value you copied
5. Save → Render redeploys. From now on:
   - Uploads go to Cloudinary (in-memory handling, no disk writes)
   - Notes survive every restart/redeploy
   - Preview and downloads stream through your server at
     `/api/notes/file/<id>` — same UX as before, works for PDF & DOCX

Without `CLOUDINARY_URL` the app simply uses local `uploads/` (development
mode) — both modes can coexist across environments.

**Safety net:** if the cloud upload ever fails (wrong cloud name, expired
secret, temporary Cloudinary outage), the app logs
`Cloudinary upload failed, saving to local disk instead` and stores the file
locally so the note is never lost. Check the Render logs for that line — it
means `CLOUDINARY_URL` needs fixing.

---

## 8. Later upgrades (when the project grows)

- **$7/mo** Starter instance: no sleep, always-on.
- **$1/mo** 1 GB disk: uploads survive restarts.
- Or keep it free and move uploads to **Cloudinary** (free tier) — see section 7.1.
