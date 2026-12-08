# Deployment Guide (Vercel)

MasteryQuiz is built as a **Vite + React** frontend paired with **Vercel Serverless Functions** (`api/*.js`) and optional **Firebase Firestore/Auth** cloud sync.

---

## 1. Environment Variables

Configure these environment variables in **Vercel → Project → Settings → Environment Variables** (never commit secrets to Git):

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | **Yes** | Google Gemini API key used server-side by `/api/generate-questions` for question generation and HEMIS auto-formatting. |
| `TELEGRAM_BOT_TOKEN` | Recommended | Bot token issued by `@BotFather` for bot commands, reminders, and `X-Telegram-Init-Data` HMAC verification. |
| `TELEGRAM_WEBHOOK_SECRET` | Recommended | Secret string validating `X-Telegram-Bot-Api-Secret-Token` on `POST /api/telegram/webhook`. |
| `CRON_SECRET` | Recommended | Bearer token (`Authorization: Bearer <CRON_SECRET>`) protecting `/api/telegram/cron-reminders` (automatically injected by Vercel Cron when configured). |
| `UPSTASH_REDIS_REST_URL` | Recommended | Upstash Redis REST endpoint storing shared deck snapshots (7-day TTL) and Telegram reminder subscriptions. |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | Upstash Redis REST authentication token paired with `UPSTASH_REDIS_REST_URL`. |
| `APP_URL` | Recommended | Public HTTPS URL of your deployment (e.g., `https://mastery-quiz-three.vercel.app`) used in Telegram WebApp buttons. |
| `TELEGRAM_BOT_USERNAME` | Optional | Bot username without `@` (defaults to `MasteryQuizBot`) for share & review deep links. |

---

## 2. Deploy to Vercel

1. **Import Repository:**
   - Sign in to [Vercel](https://vercel.com), click **Add New → Project**, and import `MunisSulaymon/MasteryQuiz`.
   - Vercel automatically detects the **Vite** framework preset (`npm run build`, output directory `dist`).
2. **Add Environment Variables:**
   - Enter all required keys from the table above for **Production** (and **Preview** if testing branches).
3. **Enable Fluid Compute (Recommended):**
   - Go to **Project Settings → Functions → Fluid Compute** and toggle **Fluid Compute** **ON**.
   - Fluid Compute reduces cold starts on `/api/*`, shares in-flight instances across concurrent requests, and handles multi-second Gemini API generation/formatting calls reliably alongside `"maxDuration": 60` in `vercel.json`.
4. **Deploy:**
   - Click **Deploy**. Once live, open `https://<YOUR_DOMAIN>/api/health` and confirm `status: "ok"` and `keyExists: true`.
5. **Post-Deploy Setup:**
   - Register your Telegram webhook (see [Telegram Setup Guide](./TELEGRAM_SETUP.md)).
   - Verify the scheduled daily reminder job appears under **Vercel → Project → Settings → Cron Jobs** (`/api/telegram/cron-reminders?mode=daily` at `0 4 * * *`).
