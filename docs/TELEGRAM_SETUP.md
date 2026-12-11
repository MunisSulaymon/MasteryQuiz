# Telegram Bot & Mini App Setup

MasteryQuiz integrates a **Telegram Mini App (TMA)** and a proactive **Habit Engine** bot (`/start`, `/review`, `/settings`) powered by Vercel Serverless Functions and Upstash Redis.

---

## 1. Create a Bot with @BotFather

1. Open [@BotFather](https://t.me/BotFather) in Telegram and send `/newbot`.
2. Choose a display name (e.g., `MasteryQuiz`) and a unique username ending in `bot` (e.g., `MasteryQuizBot`).
3. Copy the HTTP API token and store it as `TELEGRAM_BOT_TOKEN` in your `.env` / Vercel Environment Variables (**never** commit it to Git).
4. Set `TELEGRAM_BOT_USERNAME` to your bot's username without the `@` prefix.

---

## 2. Configure the Mini App URL

1. In [@BotFather](https://t.me/BotFather), send `/mybots` and select your bot.
2. Open **Bot Settings → Menu Button → Configure Menu Button** and set the URL to your deployed HTTPS domain (`APP_URL`, e.g., `https://mastery-quiz-three.vercel.app`).
3. Optionally register a Mini App short name via `/newapp` to support Telegram deep links:
   - `https://t.me/<BotUsername>?startapp=study` — Opens the study / due review flow.
   - `https://t.me/<BotUsername>?startapp=ai_generator` — Opens the AI Question Generator tab.
   - `https://t.me/<BotUsername>?startapp=share_<shareId>` — Imports a shared deck snapshot.

---

## 3. Register the Webhook (with Secret Token)

Generate a strong random secret string (at least 32 characters) and save it as `TELEGRAM_WEBHOOK_SECRET`. MasteryQuiz verifies every incoming `POST /api/telegram/webhook` request against the `X-Telegram-Bot-Api-Secret-Token` header.

Register the webhook once your app is deployed over HTTPS:

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<YOUR_DOMAIN>/api/telegram/webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>",
    "allowed_updates": ["message", "callback_query", "inline_query"]
  }'
```

Enable Inline Mode in [@BotFather](https://t.me/BotFather) via `/setinline` (placeholder e.g. `Search your decks...`) so users can type `@MasteryQuizBot <query>` in any chat.

Verify registration:

```bash
curl "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/getWebhookInfo"
```

---

## 4. How the Daily Reminder Cron Job Works

The Habit Engine tracks each user's Leitner due dates (`nextDueAt` timestamps synced securely from the Mini App via `POST /api/telegram/habit-sync` using HMAC-verified `X-Telegram-Init-Data`) and stores reminder preferences in Upstash Redis (`api/_habitStore.js`).

### Bot Commands

- **`/review`** — Counts cards due today (`nextDueAt <= endOfToday`) and replies with a **Start Review** deep-link button (`?startapp=study`) or a caught-up message.
- **`/settings`** — Opens an inline keyboard allowing students to toggle daily reminders **On/Off** and pick a preferred notification hour (`07:00`–`22:00` or custom `HH:MM`).

### Scheduled Delivery (`vercel.json`)

`vercel.json` schedules a daily Vercel Cron job:

```json
{
  "crons": [
    {
      "path": "/api/telegram/cron-reminders?mode=daily",
      "schedule": "0 4 * * *"
    }
  ]
}
```

- **Schedule:** `0 4 * * *` runs daily at **04:00 UTC** (`09:00` Uzbekistan Time, UTC+5).
- **Authorization:** `/api/telegram/cron-reminders` requires `Authorization: Bearer <CRON_SECRET>`.
- **Deduplication & Safety:** Users who already received a reminder on their local calendar date or have `0` due cards are skipped. If Telegram returns `403` (bot blocked by user), reminders are automatically disabled for that account.
- **Hourly Mode (`?mode=hourly`):** If you use an external hourly scheduler (such as a Cloudflare Worker or Vercel Pro cron), calling `/api/telegram/cron-reminders?mode=hourly` with `Authorization: Bearer <CRON_SECRET>` dispatches reminders strictly during each user's chosen `preferredHour`.
