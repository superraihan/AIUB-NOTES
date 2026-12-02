# Email Setup Guide (2 minutes)

Without this setup, the app runs in **dev fallback mode**: verification codes are
shown on screen instead of being emailed. This is why you see the yellow
"Dev Mode" box on the register page.

Real email delivery needs one thing from you: an SMTP account. The most common
choice is a Gmail account with an **App Password**. Here is how to get one.

## Step 1 - Enable 2-Step Verification on your Google account

1. Go to https://myaccount.google.com/security
2. Find **2-Step Verification** and turn it ON.
   (Google requires this before App Passwords become available.)

## Step 2 - Create an App Password

1. Go to https://myaccount.google.com/apppasswords
   (or Google Account -> Security -> search "App passwords")
2. Name it anything, e.g. "AIUB Notes".
3. Click **Create**. Google shows a **16-character password**
   (looks like `abcd efgh ijkl mnop`).

## Step 3 - Put it in .env

Open `.env` in the project root and add these 4 lines
(remove the `#` comments, use YOUR values):

```env
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-realemail@gmail.com
EMAIL_PASS=abcdefghijklmnop
```

Important:
- `EMAIL_PASS` is the **16-character App Password**, not your normal Gmail
  password. Gmail silently blocks normal passwords from apps.
- `EMAIL_USER` is the Gmail address that sends the mail (it can be your own).

## Step 4 - Restart and verify

```bash
# restart the server
node server.js

# log in as admin first (admin / admin123), then test delivery in one command:
curl -X POST http://localhost:3000/api/login -c cookies.txt \
     -H "Content-Type: application/json" \
     -d '{"username":"admin","password":"admin123"}'

curl -X POST http://localhost:3000/api/email-test \
     -b cookies.txt -H "Content-Type: application/json" \
     -d '{"to":"your-realemail@gmail.com"}'
```

If the test email arrives (check spam folder), registration codes will now go
to real student mailboxes and the yellow "Dev Mode" box will disappear
automatically.

## Troubleshooting

- `Missing credentials for "PLAIN"` -> `EMAIL_USER` / `EMAIL_PASS` missing or
  misspelled in `.env`.
- `Invalid login / 535` -> the App Password is wrong, or 2-Step Verification
  is off, or you typed your normal password instead of the App Password.
- Emails in spam -> mark one as "Not spam"; Gmail learns.
- Using another provider (Outlook, Yahoo, cPanel mail)? Same idea:
  `EMAIL_HOST` = that provider's SMTP server, `EMAIL_PORT` = 587,
  plus its username/password. Ask the provider for its SMTP settings.
- All SMTP attempts are also logged to `email-delivery.log` in the project root.
