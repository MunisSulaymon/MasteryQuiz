import express from "express";
import path from "path";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import {
  initTelegramBot,
  getTelegramBotStatus,
  handleTelegramUpdate,
  markUserOnboardingEngaged,
  resolveTelegramBotToken,
  normalizeAppUrl,
} from "./src/server/telegramBot";
import { createSharedDeck, getSharedDeck } from "./api/_shareStore.js";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));

  // Initialize Telegram Bot runner
  initTelegramBot().catch(err => {
    console.warn("[Telegram Bot] Init error:", err);
  });

  const PRIMARY_MODEL = "gemini-4-hydrogen";
  const FALLBACK_MODEL = "gemini-3.1-flash-lite";
  const MODEL_ID = PRIMARY_MODEL;
  const BACKOFF_DELAYS_MS = [2000, 4000];
  const MAX_PRIMARY_ATTEMPTS = 3;

  const sanitizeErrorText = (value: unknown): string =>
    String(value || "")
      .replace(/AIza[A-Za-z0-9_-]{16,}/g, "[REDACTED_API_KEY]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400);

  const extractGeminiErrorDetails = (error: any) => {
    const rawMessage = typeof error?.message === "string" ? error.message : String(error || "");
    let parsedEmbedded: any = null;
    const jsonStart = rawMessage.indexOf("{");
    if (jsonStart !== -1) {
      try {
        parsedEmbedded = JSON.parse(rawMessage.slice(jsonStart));
      } catch {
        parsedEmbedded = null;
      }
    }

    const embeddedError = parsedEmbedded?.error ?? parsedEmbedded ?? {};
    const statusCandidate =
      error?.status ??
      error?.statusCode ??
      error?.error?.code ??
      error?.cause?.status ??
      error?.cause?.statusCode ??
      embeddedError?.code ??
      (typeof error?.code === "number" ? error.code : undefined);

    const numericStatus = Number(statusCandidate);
    const upstreamStatus = Number.isFinite(numericStatus) && numericStatus >= 100 ? numericStatus : null;

    const upstreamCode =
      String(
        error?.error?.status ??
          embeddedError?.status ??
          error?.cause?.code ??
          (typeof error?.code === "string" ? error.code : "") ??
          error?.name ??
          ""
      ).trim() || (upstreamStatus ? `HTTP_${upstreamStatus}` : "UNKNOWN");

    const combinedMessage = [embeddedError?.message, rawMessage, error?.cause?.message]
      .filter((part) => typeof part === "string" && part.trim().length > 0)
      .join(" | ");

    return {
      upstreamStatus,
      upstreamCode,
      safeMessage: sanitizeErrorText(combinedMessage || "Unknown Gemini error"),
    };
  };

  const getGeminiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  };

  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      keyExists: !!process.env.GEMINI_API_KEY?.trim(),
      telegram: getTelegramBotStatus(),
    });
  });

  app.get("/api/telegram/status", (req, res) => {
    res.json(getTelegramBotStatus());
  });

  app.post("/api/share/create", async (req, res) => {
    try {
      const { shareId } = await createSharedDeck(req.body);
      res.json({ shareId });
    } catch (error: any) {
      const status = typeof error?.statusCode === "number" ? error.statusCode : 500;
      const code = error?.message || "SHARE_CREATE_FAILED";
      if (status >= 500) {
        console.error("[Share Create API] Failed:", error);
      }
      res.status(status).json({ error: code });
    }
  });

  app.get("/api/share/:id", async (req, res) => {
    try {
      const deck = await getSharedDeck(req.params.id);
      if (!deck) {
        res.status(404).json({ error: "LINK_EXPIRED" });
        return;
      }
      res.json(deck);
    } catch (error: any) {
      const status = typeof error?.statusCode === "number" ? error.statusCode : 500;
      const code = error?.message || "SHARE_FETCH_FAILED";
      if (status >= 500) {
        console.error("[Share Fetch API] Failed:", error);
      }
      res.status(status).json({ error: code });
    }
  });

  app.post("/api/telegram/webhook", async (req, res) => {
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (webhookSecret && req.headers['x-telegram-bot-api-secret-token'] !== webhookSecret) {
      return res.status(403).json({ ok: false, error: 'Forbidden' });
    }
    const token = resolveTelegramBotToken();
    const appUrl = normalizeAppUrl(process.env.APP_URL);
    try {
      if (token && req.body) {
        await handleTelegramUpdate(token, appUrl, req.body);
      }
      res.json({ ok: true });
    } catch (err: any) {
      console.warn("[Telegram Bot] Webhook processing error:", err?.message || err);
      res.status(500).json({ ok: false });
    }
  });

  app.post("/api/telegram/engaged", (req, res) => {
    const chatId = Number(req.body?.chatId);
    if (Number.isFinite(chatId) && chatId > 0) {
      markUserOnboardingEngaged(chatId);
    }
    res.json({ ok: true });
  });

  const resolveLanguageConfig = (rawLanguage: unknown) => {
    const normalized = typeof rawLanguage === 'string' ? rawLanguage.trim().toLowerCase() : '';
    const code: 'uz' | 'en' | 'ru' =
      normalized === 'en' || normalized === 'english' || normalized.startsWith('ingliz')
        ? 'en'
        : normalized === 'ru' || normalized === 'russian' || normalized.startsWith('rus')
          ? 'ru'
          : 'uz';

    if (code === 'en') {
      return {
        code,
        promptLanguage: 'English',
        orthographyRule:
          'Strictly write every question stem, all 4 options, and the topic in clear academic English (even if the source text is in Uzbek or another language). Keep sourceSnippet concise and grounded in the source material.',
        variantLabel: 'Option',
        errors: {
          shortText: 'Text is too short. At least 50 characters are required.',
          missingKey: 'GEMINI_API_KEY was not found on the server. Check your API key in Settings > Secrets.',
          retryFailed: 'Failed to complete the AI request.',
          emptyResponse: 'AI returned an empty response. Please try again.',
          invalidJson: 'Failed to read the AI response format.',
          noQuestions: 'AI could not generate questions from this text. Please review the text and try again.',
          invalidKey: 'GEMINI_API_KEY is invalid or unauthorized. Please check Settings > Secrets.',
          modelNotFound: 'Configured AI model was not found or is unavailable for this API key (404).',
          rateLimit: 'AI request quota exceeded (429). Please try again shortly.',
          timeout: 'AI request timed out (504). Try reducing the question count or text length.',
          unavailable: 'AI service is currently busy (503). Please try again in a few seconds.',
          serverError: 'A server error occurred while generating questions. Please try again.',
        },
      };
    }

    if (code === 'ru') {
      return {
        code,
        promptLanguage: 'Russian',
        orthographyRule:
          'Strictly write every question stem, all 4 options, and the topic in clear academic Russian (even if the source text is in another language).',
        variantLabel: 'Вариант',
        errors: {
          shortText: 'Текст слишком короткий. Требуется минимум 50 символов.',
          missingKey: 'GEMINI_API_KEY не найден на сервере. Проверьте ключ в Settings > Secrets.',
          retryFailed: 'Не удалось выполнить запрос к AI.',
          emptyResponse: 'AI вернул пустой ответ. Попробуйте ещё раз.',
          invalidJson: 'Ошибка чтения ответа AI.',
          noQuestions: 'AI не смог создать вопросы. Проверьте текст и попробуйте снова.',
          invalidKey: 'GEMINI_API_KEY недействителен или нет доступа. Проверьте ключ в Settings > Secrets.',
          modelNotFound: 'Указанная модель AI не найдена или недоступна для этого API-ключа (404).',
          rateLimit: 'Превышен лимит запросов к AI (429). Попробуйте позже.',
          timeout: 'Превышено время ожидания ответа AI (504). Уменьшите количество вопросов или объём текста.',
          unavailable: 'Сервис AI временно перегружен (503). Повторите попытку через несколько секунд.',
          serverError: 'Произошла ошибка сервера при генерации вопросов. Попробуйте снова.',
        },
      };
    }

    return {
      code: 'uz' as const,
      promptLanguage: 'Uzbek (New 2026 Uzbek Latin alphabet)',
      orthographyRule:
        'Strictly write every question stem, all 4 options, and the topic in Uzbek using the NEW 2026 Uzbek Latin alphabet: ALWAYS use "ö"/"Ö" (NEVER "o\'" or "oʻ"), ALWAYS use "ğ"/"Ğ" (NEVER "g\'" or "gʻ"), ALWAYS use "ş"/"Ş" (NEVER "sh"/"Sh"), ALWAYS use "ç"/"Ç" (NEVER "ch"/"Ch"), and ALWAYS use standard Latin "i" (NEVER Turkish dotless "ı"). Keep straight "\'" only for glottal stops (e.g., ta\'lim, ma\'ruza, a\'lo, e\'tibor). Read and comprehend the source material even if it is written in legacy Uzbek Latin (o\', g\', sh, ch) or Cyrillic.',
      variantLabel: 'Variant',
      errors: {
        shortText: 'Matn juda qisqa. Kamida 50 ta belgi kerak.',
        missingKey: "Serverda GEMINI_API_KEY topilmadi. Settings > Secrets bölimidan API kalitini tekşiring.",
        retryFailed: "AI sörovini bajarib bölmadi.",
        emptyResponse: "AI böş javob qaytardi. Qaytadan urinib köring.",
        invalidJson: "AI javobini öqişda xatolik yuz berdi.",
        noQuestions: "AI savollarni yarata olmadi. Iltimos matnni tekşirib qayta urinib köring.",
        invalidKey: "GEMINI_API_KEY yaroqsiz yoki ruxsat berilmagan. Settings > Secrets bölimidan API kalitini tekşiring.",
        modelNotFound: "Tanlangan AI modeli topilmadi yoki bu API kalit uçun ruxsat berilmagan (404).",
        rateLimit: "AI sörovlar limiti tugadi (429). Birozdan söng qayta urinib köring.",
        timeout: "AI javobi kutiş vaqti tugadi (504). Savollar sonini yoki matn hajmini kamaytirib köring.",
        unavailable: "AI xizmati hozir band (503). Iltimos bir neça soniyadan söng qayta urinib köring.",
        serverError: "Savollarni yaratişda server xatosi yuz berdi. Qaytadan urinib köring.",
      },
    };
  };

  app.post('/api/generate-questions', async (req, res) => {
    const requestStartMs = Date.now();
    const { text, numQuestions, difficulty, language } = req.body ?? {};
    const langConfig = resolveLanguageConfig(language);
    const trimmedText = typeof text === 'string' ? text.trim() : '';

    if (trimmedText.length < 50) {
      return res.status(400).json({ error: langConfig.errors.shortText });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: langConfig.errors.missingKey,
        code: 'MISSING_API_KEY',
        model: MODEL_ID,
      });
    }

    const requestedCount = Math.min(30, Math.max(1, Math.round(Number(numQuestions) || 5)));
    const targetDifficulty =
      difficulty === 'oson' || difficulty === 'orta' || difficulty === 'qiyin' ? difficulty : 'orta';

    let activeModel = PRIMARY_MODEL;

    const generateWithRetryAndFallback = async () => {
      const requestPayload = {
        model: PRIMARY_MODEL,
        contents: `Generate exactly ${requestedCount} multiple-choice exam questions in ${langConfig.promptLanguage} from the following study material.

Target difficulty: ${targetDifficulty} (use "oson", "orta", or "qiyin").
Source material:
${trimmedText}`,
        config: {
          systemInstruction: `You are an expert academic professor and psychometrician creating university-grade multiple-choice exam questions in ${langConfig.promptLanguage}.
Rules:
1. Base every question strictly on the provided source material.
2. Provide exactly 4 distinct, plausible options per question (no option prefixes like "A)" or "#").
3. BALANCE OPTION LENGTHS (CRITICAL): All 4 options (the correct answer and all 3 distractors) MUST be roughly equal in character count and word count (within a 15-20% variance). Never make the correct answer noticeably longer, more specific, or more detailed than the distractors.
4. FORBIDDEN META-OPTIONS: Strictly forbid options such as "Barçasi töğri", "Barchasi to'g'ri", "Yuqoridagilarning barçasi", "Hammasi", "Heç biri", "Hech biri", "Töğri javob yöq", "All of the above", "None of the above", or similar catch-all choices.
5. MISCONCEPTION-BASED DISTRACTORS: Design every distractor around a realistic student misconception (e.g., confusing closely related mechanisms, reversing cause/effect, misapplying a condition, or boundary/sign errors). Distractors must match the correct answer's grammatical structure, technical vocabulary, and level of detail.
6. Set correctIndex to the 0-based index (0, 1, 2, or 3) of the single correct option, and vary correctIndex naturally across questions.
7. Use difficulty values strictly from: "oson", "orta", "qiyin" (matching target difficulty "${targetDifficulty}" primarily).
8. Use bloomsLevel values strictly from: "Remember", "Understand", "Apply", "Analyze".
9. Provide a concise topic label, a confidenceScore integer (70-100), and a sourceSnippet containing the exact quote from the source text that proves the correct answer.
10. LANGUAGE & ORTHOGRAPHY: ${langConfig.orthographyRule}`,
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: {
                      type: Type.STRING,
                      description: 'The question stem.',
                    },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Exactly 4 answer choices.',
                    },
                    correctIndex: {
                      type: Type.INTEGER,
                      description: '0-based index (0 to 3) of the correct option.',
                    },
                    difficulty: {
                      type: Type.STRING,
                      description: 'One of: oson, orta, qiyin.',
                    },
                    topic: {
                      type: Type.STRING,
                      description: 'Concise topic or subtopic.',
                    },
                    bloomsLevel: {
                      type: Type.STRING,
                      description: 'One of: Remember, Understand, Apply, Analyze.',
                    },
                    confidenceScore: {
                      type: Type.INTEGER,
                      description: 'Confidence score from 70 to 100.',
                    },
                    sourceSnippet: {
                      type: Type.STRING,
                      description: 'Exact quote or sentence from the source text proving the correct answer.',
                    },
                  },
                  required: ['text', 'options', 'correctIndex', 'difficulty', 'sourceSnippet'],
                },
              },
            },
            required: ['questions'],
          },
        },
      };

      let primaryError: any = null;
      for (let attempt = 1; attempt <= MAX_PRIMARY_ATTEMPTS; attempt++) {
        try {
          activeModel = PRIMARY_MODEL;
          return await ai.models.generateContent({ ...requestPayload, model: PRIMARY_MODEL });
        } catch (err: any) {
          primaryError = err;
          const diag = extractGeminiErrorDetails(err);
          const upperMsg = diag.safeMessage.toUpperCase();
          const upperCode = diag.upstreamCode.toUpperCase();
          const isAuthOrClient =
            diag.upstreamStatus === 400 ||
            diag.upstreamStatus === 401 ||
            diag.upstreamStatus === 403 ||
            upperCode === 'PERMISSION_DENIED' ||
            upperCode === 'UNAUTHENTICATED' ||
            upperMsg.includes('API_KEY_INVALID') ||
            upperMsg.includes('API KEY NOT VALID');
          if (isAuthOrClient) {
            throw err;
          }

          const isRetryable =
            diag.upstreamStatus === 503 ||
            diag.upstreamStatus === 429 ||
            diag.upstreamStatus === 500 ||
            upperCode === 'UNAVAILABLE' ||
            upperCode === 'RESOURCE_EXHAUSTED' ||
            upperCode === 'RATE_LIMIT' ||
            upperCode === 'INTERNAL' ||
            upperCode === 'ECONNRESET' ||
            upperCode === 'ETIMEDOUT' ||
            upperMsg.includes('UNAVAILABLE') ||
            upperMsg.includes('RESOURCE_EXHAUSTED') ||
            upperMsg.includes('HIGH DEMAND');

          const elapsedMs = Date.now() - requestStartMs;
          if (isRetryable && attempt < MAX_PRIMARY_ATTEMPTS && elapsedMs < 46000) {
            const waitMs = BACKOFF_DELAYS_MS[attempt - 1] ?? 4000;
            console.warn('[AI Generator] Retrying primary model after transient/rate-limit error:', {
              model: PRIMARY_MODEL,
              attempt,
              nextAttempt: attempt + 1,
              waitMs,
              upstreamStatus: diag.upstreamStatus,
              upstreamCode: diag.upstreamCode,
              elapsedMs,
            });
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            continue;
          }
          break;
        }
      }

      const primaryDiag = extractGeminiErrorDetails(primaryError);
      console.warn('[AI Generator] Primary model exhausted retries, falling back to:', {
        failedModel: PRIMARY_MODEL,
        fallbackModel: FALLBACK_MODEL,
        upstreamStatus: primaryDiag.upstreamStatus,
        upstreamCode: primaryDiag.upstreamCode,
        elapsedMs: Date.now() - requestStartMs,
      });

      activeModel = FALLBACK_MODEL;
      return await ai.models.generateContent({ ...requestPayload, model: FALLBACK_MODEL });
    };

    try {
      const response = await generateWithRetryAndFallback();
      const rawJson = (response.text ?? '').trim();

      if (!rawJson) {
        return res.status(500).json({ error: langConfig.errors.emptyResponse });
      }

      let parsed: { questions?: any[] };
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        console.error('[AI Generator] Failed to parse Gemini JSON:', rawJson.slice(0, 300));
        return res.status(500).json({ error: langConfig.errors.invalidJson });
      }

      const rawList = Array.isArray(parsed?.questions) ? parsed.questions : [];
      const validDifficulties = new Set(['oson', 'orta', 'qiyin']);
      const validBlooms = new Set(['Remember', 'Understand', 'Apply', 'Analyze']);

      const rawQuestions = rawList
        .map((q) => {
          const questionText = typeof q?.text === 'string' ? q.text.trim() : '';
          const rawOptions = Array.isArray(q?.options)
            ? q.options.map((opt: unknown) => (typeof opt === 'string' ? opt.trim() : '')).filter(Boolean)
            : [];

          if (!questionText || rawOptions.length < 2) return null;

          const options = rawOptions.slice(0, 4);
          while (options.length < 4) {
            options.push(`${langConfig.variantLabel} ${options.length + 1}`);
          }

          const rawIdx = Number(q?.correctIndex);
          const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < 4 ? rawIdx : 0;
          const qDiff = validDifficulties.has(q?.difficulty) ? q.difficulty : targetDifficulty;
          const bloomsLevel = validBlooms.has(q?.bloomsLevel) ? q.bloomsLevel : 'Understand';
          const rawConfidence = Number(q?.confidenceScore);
          const confidenceScore =
            Number.isFinite(rawConfidence) ? Math.min(100, Math.max(50, Math.round(rawConfidence))) : 88;

          const snippet =
            typeof q?.sourceSnippet === 'string' && q.sourceSnippet.trim()
              ? q.sourceSnippet.trim()
              : typeof q?.sourceReference === 'string' && q.sourceReference.trim()
                ? q.sourceReference.trim()
                : undefined;

          return {
            text: questionText,
            options,
            correctIndex,
            difficulty: qDiff,
            topic: typeof q?.topic === 'string' && q.topic.trim() ? q.topic.trim() : null,
            bloomsLevel,
            confidenceScore,
            sourceSnippet: snippet,
            sourceReference: snippet,
            source_platform: 'exam' as const,
            createdBy: 'ai',
            timesUsed: 0,
            timesCorrect: 0,
            timesIncorrect: 0,
          };
        })
        .filter((q): q is NonNullable<typeof q> => q !== null);

      if (rawQuestions.length === 0) {
        return res.status(500).json({ error: langConfig.errors.noQuestions });
      }

      // Layer 2 Post-Processing:
      // 1. Detect option length imbalance or forbidden catch-all options and rewrite via Gemini.
      // 2. Shuffle options via Fisher-Yates and update correctIndex.
      const forbiddenMetaOptionPattern =
        /^(bar(?:ch|ç)asi(\s+t[oö](?:['ʻ]?g|ğ)['ʻ]?ri)?|yuqoridagilarning\s+bar(?:ch|ç)asi|hammasi(\s+t[oö](?:['ʻ]?g|ğ)['ʻ]?ri)?|he(?:ch|ç)\s+biri|he(?:ch|ç)\s+qaysi|t[oö](?:['ʻ]?g|ğ)['ʻ]?ri\s+javob\s+y[oö]q|all\s+of\s+the\s+above|none\s+of\s+the\s+above|все\s+перечисленное|ни\s+один\s+из\s+вариантов)[\s.!?]*$/i;

      const needsOptionRewrite = (options: string[], correctIndex: number): boolean => {
        if (options.some((opt) => forbiddenMetaOptionPattern.test(opt.trim()))) {
          return true;
        }
        const correctLen = options[correctIndex]?.trim().length ?? 0;
        const distractorLens = options
          .filter((_, idx) => idx !== correctIndex)
          .map((opt) => opt.trim().length);
        if (distractorLens.length === 0) return false;

        const maxDistractorLen = Math.max(...distractorLens);
        const minDistractorLen = Math.min(...distractorLens);
        const avgDistractorLen = distractorLens.reduce((sum, len) => sum + len, 0) / distractorLens.length;

        if (maxDistractorLen === 0 || correctLen > maxDistractorLen * 1.5) {
          return true;
        }
        if (minDistractorLen > 0 && correctLen < minDistractorLen * 0.5) {
          return true;
        }
        if (avgDistractorLen > 0 && correctLen < avgDistractorLen * 0.55) {
          return true;
        }
        return false;
      };

      const rewriteBalancedQuestion = async <T extends { text: string; options: string[]; correctIndex: number; sourceSnippet?: string }>(
        q: T
      ): Promise<T> => {
        try {
          const allLens = q.options.map((o) => o.trim().length).filter((n) => n > 0);
          const avgLen = allLens.length > 0 ? Math.round(allLens.reduce((a, b) => a + b, 0) / allLens.length) : 50;
          const targetMin = Math.max(15, Math.round(avgLen * 0.8));
          const targetMax = Math.max(targetMin + 12, Math.round(avgLen * 1.2));

          const rewriteResponse = await ai.models.generateContent({
            model: activeModel,
            contents: `Rewrite the 4 answer options for this ${langConfig.promptLanguage} multiple-choice question so all 4 options are balanced in length and style while preserving exact factual accuracy.

Question: ${q.text}
Current correct answer: ${q.options[q.correctIndex]}
Current options: ${JSON.stringify(q.options)}
${q.sourceSnippet ? `Source evidence: "${q.sourceSnippet}"` : ''}

Target character length per option: roughly ${targetMin}–${targetMax} characters (within 15–20% of each other).`,
            config: {
              systemInstruction: `You are an expert psychometric editor balancing multiple-choice options in ${langConfig.promptLanguage}.
Rules:
1. Keep the question meaning and factual answer intact.
2. Return exactly 4 options where the correct option and all 3 distractors have roughly equal character and word counts (within 15-20% variance).
3. Each distractor must reflect a realistic student misconception using similar vocabulary and grammatical structure as the correct answer.
4. NEVER use "Barçasi töğri", "Barchasi to'g'ri", "Heç biri", "Hech biri", "All of the above", or "None of the above".
5. Set correctIndex (0-3) to the single factually accurate option.
6. LANGUAGE & ORTHOGRAPHY: ${langConfig.orthographyRule}`,
              responseMimeType: 'application/json',
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: 'Exactly 4 balanced answer options.',
                  },
                  correctIndex: {
                    type: Type.INTEGER,
                    description: '0-based index (0 to 3) of the correct option.',
                  },
                },
                required: ['options', 'correctIndex'],
              },
            },
          });

          const parsedRewrite = JSON.parse((rewriteResponse.text ?? '').trim());
          const rewrittenOptions = Array.isArray(parsedRewrite?.options)
            ? parsedRewrite.options.map((opt: unknown) => (typeof opt === 'string' ? opt.trim() : '')).filter(Boolean)
            : [];
          const rewrittenIdx = Number(parsedRewrite?.correctIndex);

          if (
            rewrittenOptions.length === 4 &&
            Number.isInteger(rewrittenIdx) &&
            rewrittenIdx >= 0 &&
            rewrittenIdx < 4 &&
            !rewrittenOptions.some((opt: string) => forbiddenMetaOptionPattern.test(opt))
          ) {
            return {
              ...q,
              options: rewrittenOptions,
              correctIndex: rewrittenIdx,
            };
          }
        } catch (rewriteErr) {
          console.warn('[AI Generator] Option balance rewrite skipped for question:', rewriteErr);
        }
        return q;
      };

      const shuffleQuestionOptions = <T extends { options: string[]; correctIndex: number }>(q: T): T => {
        const tagged = q.options.map((optionText, idx) => ({
          optionText,
          isCorrect: idx === q.correctIndex,
        }));
        for (let i = tagged.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
        }
        const shuffledCorrectIndex = tagged.findIndex((item) => item.isCorrect);
        return {
          ...q,
          options: tagged.map((item) => item.optionText),
          correctIndex: shuffledCorrectIndex >= 0 ? shuffledCorrectIndex : 0,
        };
      };

      const postProcessQuestions = async <T extends { text: string; options: string[]; correctIndex: number; sourceSnippet?: string }>(
        items: T[]
      ): Promise<T[]> => {
        const canRewriteOptions = Date.now() - requestStartMs < 38000;
        const balanced = canRewriteOptions
          ? await Promise.all(
              items.map((item) =>
                needsOptionRewrite(item.options, item.correctIndex) && Date.now() - requestStartMs < 42000
                  ? rewriteBalancedQuestion(item)
                  : Promise.resolve(item)
              )
            )
          : items;
        return balanced.map(shuffleQuestionOptions);
      };

      const questions = await postProcessQuestions(rawQuestions);

      const summary = {
        total: questions.length,
        difficultyCounts: {
          oson: questions.filter((q) => q.difficulty === 'oson').length,
          orta: questions.filter((q) => q.difficulty === 'orta').length,
          qiyin: questions.filter((q) => q.difficulty === 'qiyin').length,
        },
      };

      return res.json({ success: true, questions, summary, model: activeModel });
    } catch (error: any) {
      const diag = extractGeminiErrorDetails(error);
      const upperMsg = diag.safeMessage.toUpperCase();
      const upperCode = diag.upstreamCode.toUpperCase();
      const elapsedMs = Date.now() - requestStartMs;

      console.error('[AI Generator] Gemini API error:', {
        upstreamStatus: diag.upstreamStatus,
        upstreamCode: diag.upstreamCode,
        model: activeModel,
        elapsedMs,
        hasApiKey: Boolean(apiKey),
        apiKeyLength: apiKey.length,
        message: diag.safeMessage,
      });

      const isKeyError =
        diag.upstreamStatus === 401 ||
        diag.upstreamStatus === 403 ||
        upperCode === 'PERMISSION_DENIED' ||
        upperCode === 'UNAUTHENTICATED' ||
        upperMsg.includes('PERMISSION_DENIED') ||
        upperMsg.includes('API_KEY_INVALID') ||
        upperMsg.includes('API KEY NOT VALID');

      if (isKeyError) {
        return res.status(diag.upstreamStatus === 401 ? 401 : 403).json({
          error: langConfig.errors.invalidKey,
          code: diag.upstreamCode,
          upstreamStatus: diag.upstreamStatus,
          model: activeModel,
          details: diag.safeMessage,
        });
      }
      if (diag.upstreamStatus === 400) {
        return res.status(400).json({
          error: langConfig.errors.invalidKey,
          code: diag.upstreamCode,
          upstreamStatus: diag.upstreamStatus,
          model: activeModel,
          details: diag.safeMessage,
        });
      }
      if (diag.upstreamStatus === 404 || upperCode === 'NOT_FOUND' || upperMsg.includes('NOT_FOUND')) {
        return res.status(404).json({
          error: langConfig.errors.modelNotFound,
          code: diag.upstreamCode,
          upstreamStatus: diag.upstreamStatus,
          model: activeModel,
          details: diag.safeMessage,
        });
      }
      if (diag.upstreamStatus === 429 || upperCode === 'RESOURCE_EXHAUSTED' || upperMsg.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error: langConfig.errors.rateLimit,
          code: diag.upstreamCode,
          upstreamStatus: diag.upstreamStatus,
          model: activeModel,
          details: diag.safeMessage,
        });
      }
      if (
        diag.upstreamStatus === 504 ||
        upperCode === 'DEADLINE_EXCEEDED' ||
        upperCode === 'ETIMEDOUT' ||
        upperCode === 'ABORT_ERR' ||
        upperCode === 'ABORTERROR' ||
        upperMsg.includes('TIMED OUT') ||
        upperMsg.includes('DEADLINE_EXCEEDED')
      ) {
        return res.status(504).json({
          error: langConfig.errors.timeout,
          code: diag.upstreamCode,
          upstreamStatus: diag.upstreamStatus,
          model: activeModel,
          details: diag.safeMessage,
        });
      }
      if (diag.upstreamStatus === 503 || upperCode === 'UNAVAILABLE' || upperMsg.includes('UNAVAILABLE')) {
        return res.status(503).json({
          error: langConfig.errors.unavailable,
          code: diag.upstreamCode,
          upstreamStatus: diag.upstreamStatus,
          model: activeModel,
          details: diag.safeMessage,
        });
      }

      return res.status(500).json({
        error: langConfig.errors.serverError,
        code: diag.upstreamCode,
        upstreamStatus: diag.upstreamStatus,
        model: activeModel,
        details: diag.safeMessage,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      // Avoid sending index.html for missing assets or source code files like .tsx
      const ext = path.extname(req.path);
      if (ext && ext !== '.html') {
        res.status(404).send('Not Found');
        return;
      }
      if (req.path.startsWith('/src/') || req.path.startsWith('/node_modules/')) {
        res.status(404).send('Not Found');
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
