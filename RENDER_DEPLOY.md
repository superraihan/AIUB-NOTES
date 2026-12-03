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
| Uploaded note disappears later | Free tier has no persistent disk — expected (see section 1). |

---

## 8. Later upgrades (when the project grows)

- **$7/mo** Starter instance: no sleep, always-on.
- **$1/mo** 1 GB disk: uploads survive restarts.
- Or keep it free and move uploads to **Cloudinary** (free tier) — ask me and I'll wire it.
