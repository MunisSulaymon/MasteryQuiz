<div align="center">

# MasteryQuiz

**AI-powered HEMIS exam preparation platform built on spaced repetition and Telegram Mini Apps.**

[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0F172A?style=for-the-badge&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=FFD62E)](https://vite.dev/)
[![Telegram](https://img.shields.io/badge/Telegram_Mini_App-26A5E4?style=for-the-badge&logo=telegram&logoColor=FFFFFF)](https://core.telegram.org/bots/webapps)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=FFFFFF)](https://ai.google.dev/)

</div>

> Memorizing massive question banks the night before an exam creates the illusion of competence. MasteryQuiz turns raw university lecture notes into balanced practice tests and schedules reviews using cognitive science so students retain knowledge until 100% mastery.

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/preview-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/preview.svg" />
  <img src="docs/assets/preview.svg" alt="MasteryQuiz — Dashboard Preview" width="760" />
</picture>

<br />

[Quick Start](#-quick-start) · [Features](#-features) · [Docs](#-documentation)

</div>

---

## 🎯 Why MasteryQuiz?

**The Problem:** University students using the HEMIS platform often face hundreds of unorganized test questions, plain-text dumps, PDF handouts, and last-minute cramming with no structured way to track weak areas.

**The Solution:** MasteryQuiz combines **Google Gemini AI** with a **3-Box Leitner Spaced Repetition System**. Students upload PDFs, DOCX files, or lecture notes, convert them into strict HEMIS format (`++++`, `====`, `#`), and study daily inside the web app or directly inside Telegram.

---

## ✨ Features

| Feature | Description |
| :--- | :--- |
| **AI Question Generator** | Extracts text from PDF, DOCX, TXT, CSV, or JSON files and converts lecture notes into balanced 4-option HEMIS tests via Gemini AI. |
| **Leitner System** | Adaptive 3-box spaced repetition engine with a dedicated Weakness Vault (Mistake Clinic) for stubborn questions. |
| **Telegram Mini App** | Native TMA experience with haptic feedback, daily spaced-repetition reminders (`/review`, `/settings`), and instant deep-link launching. |
| **Bilingual Support** | Complete Uzbek (2026 Latin alphabet: `ö`, `ğ`, `ş`, `ç`) and English interface across both web and Telegram Bot workflows. |
| **Guest Mode** | Instant offline-first local storage workflow with zero sign-up required, plus optional Firebase cloud synchronization. |
| **Social Sharing** | One-click deck sharing generating both `t.me/MasteryQuizBot` Mini App deep links and standard web preview URLs via Upstash Redis. |

---

## ⚡ Quick Start

Run MasteryQuiz locally in a few commands:

```bash
git clone https://github.com/MunisSulaymon/MasteryQuiz.git
cd MasteryQuiz
npm install
cp .env.example .env
npm run dev
```

<details>
<summary>Environment Variables Configuration (click to expand)</summary>

Add the following variables to your local `.env` file (or Vercel Project Settings) without quotes or hardcoded secrets:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `GEMINI_API_KEY` | Yes | Server-side Google Gemini API key for question generation and HEMIS formatting. |
| `TELEGRAM_BOT_TOKEN` | Optional | Bot token from `@BotFather` for Telegram Bot commands and `initData` verification. |
| `TELEGRAM_BOT_USERNAME` | Optional | Bot username (defaults to `MasteryQuizBot`) for Mini App deep links. |
| `TELEGRAM_WEBHOOK_SECRET` | Optional | Secret token validating incoming Telegram webhook requests. |
| `APP_URL` | Optional | Public deployment URL opened by Telegram WebApp buttons. |
| `UPSTASH_REDIS_REST_URL` | Optional | Upstash Redis REST endpoint for 7-day deck sharing and bot reminder state. |
| `UPSTASH_REDIS_REST_TOKEN` | Optional | Upstash Redis REST token paired with the URL above. |
| `CRON_SECRET` | Optional | Bearer secret authenticating scheduled `/api/telegram/cron-reminders` runs. |

</details>

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Motion, Lucide React |
| **Document Parsing** | Client-side lazy extraction via `pdfjs-dist` (PDF), `mammoth` (DOCX), and `FileReader` |
| **AI Engine** | Google Gemini API (`@google/genai` server-side SDK) |
| **Backend & Cron** | Vercel Serverless Functions, Express (`server.ts` dev/runtime proxy) |
| **Storage & Auth** | Firebase Firestore & Auth (cloud sync), `localStorage` (offline guest mode), Upstash Redis |
| **Messaging** | Telegram Mini App SDK & Telegram Bot API |

```text
MasteryQuiz/
├── api/                         # Vercel Serverless Functions
│   ├── generate-questions.js    # Gemini question generator & HEMIS auto-formatter
│   ├── share/                   # Deck sharing endpoints (create & fetch)
│   └── telegram/                # Webhook, habit sync, engagement, & daily cron reminders
├── docs/                        # Project guides & media assets
├── src/
│   ├── components/
│   │   ├── m3/                  # Material 3 UI primitives
│   │   ├── modals/              # Share, Settings, & Pack selection modals
│   │   ├── navigation/          # App shell, navigation bar, & drawers
│   │   └── views/               # Dashboard, Quiz, Mistake Clinic, Exam Simulator, & AI views
│   ├── context/                 # Language, Theme, Navigation, & Telegram providers
│   ├── services/                # Data persistence, habit sync, quiz engine, & TMA helpers
│   ├── utils/                   # HEMIS parser/formatter & PDF/DOCX file extractor
│   └── translations.ts          # Bilingual UZ (2026 alphabet) & EN strings
├── server.ts                    # Local Express + Vite middleware server
├── vercel.json                  # Vercel routing, security headers, & cron schedule
└── .env.example                 # Environment variable template
```

---

## 📚 Documentation

Detailed guides, architecture notes, and contributor resources live in the [`docs/`](./docs/) directory:

- [**HEMIS Format Specification**](./docs/HEMIS_FORMAT.md) — Syntax rules (`++++`, `====`, `#`), bulk file upload, and AI auto-formatting.
- [**Telegram Bot & Mini App Setup**](./docs/TELEGRAM_SETUP.md) — BotFather setup, Mini App URL, webhook registration, and daily cron reminders.
- [**Deployment Guide**](./docs/DEPLOYMENT.md) — Environment variables and Vercel production setup (including Fluid Compute).

---

## 🤝 Contributing

Contributions from students and developers are always welcome!

1. **Fork** the repository on GitHub (`MunisSulaymon/MasteryQuiz`).
2. **Create a feature branch** (`git checkout -b feat/your-feature-name`).
3. **Commit your changes** with clear, concise messages.
4. **Push** to your branch (`git push origin feat/your-feature-name`).
5. **Open a Pull Request** describing what changed and why.

---

## 📄 License

Licensed under the MIT License.  
Copyright (c) 2026 MunisSulaymon  
See the [LICENSE](LICENSE) file for the full text.
