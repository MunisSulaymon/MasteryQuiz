import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { text, numQuestions, difficulty, language } = req.body ?? {};
  const trimmedText = typeof text === 'string' ? text.trim() : '';

  if (trimmedText.length < 50) {
    return res.status(400).json({ error: 'Matn juda qisqa. Kamida 50 ta belgi kerak.' });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return res.status(500).json({
      error: "Serverda GEMINI_API_KEY topilmadi. Vercel Environment Variables bo'limidan API kalitini sozlang.",
    });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const requestedCount = Math.min(30, Math.max(1, Math.round(Number(numQuestions) || 5)));
  const targetDifficulty =
    difficulty === 'oson' || difficulty === 'orta' || difficulty === 'qiyin' ? difficulty : 'orta';
  const targetLanguage = typeof language === 'string' && language.trim() ? language.trim() : 'Uzbek';

  const requestPayload = {
    model: 'gemini-4-hydrogen',
    contents: `Generate exactly ${requestedCount} multiple-choice exam questions in ${targetLanguage} from the following study material.

Target difficulty: ${targetDifficulty} (use "oson", "orta", or "qiyin").
Source material:
${trimmedText}`,
    config: {
      systemInstruction: `You are an expert academic professor and psychometrician creating university-grade multiple-choice exam questions in ${targetLanguage}.
Rules:
1. Base every question strictly on the provided source material.
2. Provide exactly 4 distinct, plausible options per question (no option prefixes like "A)" or "#").
3. BALANCE OPTION LENGTHS (CRITICAL): All 4 options (the correct answer and all 3 distractors) MUST be roughly equal in character count and word count (within a 15-20% variance). Never make the correct answer noticeably longer, more specific, or more detailed than the distractors.
4. FORBIDDEN META-OPTIONS: Strictly forbid options such as "Barchasi to'g'ri", "Yuqoridagilarning barchasi", "Hammasi", "Hech biri", "To'g'ri javob yo'q", "All of the above", "None of the above", or similar catch-all choices.
5. MISCONCEPTION-BASED DISTRACTORS: Design every distractor around a realistic student misconception (e.g., confusing closely related mechanisms, reversing cause/effect, misapplying a condition, or boundary/sign errors). Distractors must match the correct answer's grammatical structure, technical vocabulary, and level of detail.
6. Set correctIndex to the 0-based index (0, 1, 2, or 3) of the single correct option, and vary correctIndex naturally across questions.
7. Use difficulty values strictly from: "oson", "orta", "qiyin" (matching target difficulty "${targetDifficulty}" primarily).
8. Use bloomsLevel values strictly from: "Remember", "Understand", "Apply", "Analyze".
9. Provide a concise topic label, a confidenceScore integer (70-100), and a sourceSnippet containing the exact quote from the source text that proves the correct answer.
10. When writing in Uzbek, use straight apostrophes (') for o' and g'.`,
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

  try {
    let response;
    const maxRetries = 2;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        response = await ai.models.generateContent(requestPayload);
        break;
      } catch (err) {
        const status = Number(err?.status ?? err?.code);
        const message = String(err?.message || '');
        const isTransient =
          status === 503 || status === 500 || message.includes('UNAVAILABLE') || message.includes('"code":503');
        if (isTransient && attempt < maxRetries) {
          await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }

    const rawJson = (response?.text ?? '').trim();
    if (!rawJson) {
      return res.status(500).json({ error: "AI bo'sh javob qaytardi. Qaytadan urinib ko'ring." });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      console.error('[Vercel AI Generator] Failed to parse Gemini JSON:', rawJson.slice(0, 300));
      return res.status(500).json({ error: "AI javobini o'qishda xatolik yuz berdi." });
    }

    const rawList = Array.isArray(parsed?.questions) ? parsed.questions : [];
    const validDifficulties = new Set(['oson', 'orta', 'qiyin']);
    const validBlooms = new Set(['Remember', 'Understand', 'Apply', 'Analyze']);

    const rawQuestions = rawList
      .map((q) => {
        const questionText = typeof q?.text === 'string' ? q.text.trim() : '';
        const rawOptions = Array.isArray(q?.options)
          ? q.options.map((opt) => (typeof opt === 'string' ? opt.trim() : '')).filter(Boolean)
          : [];

        if (!questionText || rawOptions.length < 2) return null;

        const options = rawOptions.slice(0, 4);
        while (options.length < 4) {
          options.push(`Variant ${options.length + 1}`);
        }

        const rawIdx = Number(q?.correctIndex);
        const correctIndex = Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < 4 ? rawIdx : 0;
        const qDiff = validDifficulties.has(q?.difficulty) ? q.difficulty : targetDifficulty;
        const bloomsLevel = validBlooms.has(q?.bloomsLevel) ? q.bloomsLevel : 'Understand';
        const rawConfidence = Number(q?.confidenceScore);
        const confidenceScore = Number.isFinite(rawConfidence)
          ? Math.min(100, Math.max(50, Math.round(rawConfidence)))
          : 88;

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
          source_platform: 'exam',
          createdBy: 'ai',
          timesUsed: 0,
          timesCorrect: 0,
          timesIncorrect: 0,
        };
      })
      .filter(Boolean);

    if (rawQuestions.length === 0) {
      return res
        .status(500)
        .json({ error: "AI savollarni yarata olmadi. Iltimos matnni tekshirib qayta urinib ko'ring." });
    }

    const forbiddenMetaOptionPattern =
      /^(barchasi(\s+to'g'ri)?|yuqoridagilarning\s+barchasi|hammasi(\s+to'g'ri)?|hech\s+biri|hech\s+qaysi|to'g'ri\s+javob\s+yo'q|all\s+of\s+the\s+above|none\s+of\s+the\s+above|все\s+перечисленное|ни\s+один\s+из\s+вариантов)[\s.!?]*$/i;

    const needsOptionRewrite = (options, correctIndex) => {
      if (options.some((opt) => forbiddenMetaOptionPattern.test(opt.trim()))) {
        return true;
      }
      const correctLen = options[correctIndex]?.trim().length ?? 0;
      const distractorLens = options.filter((_, idx) => idx !== correctIndex).map((opt) => opt.trim().length);
      if (distractorLens.length === 0) return false;

      const maxDistractorLen = Math.max(...distractorLens);
      const minDistractorLen = Math.min(...distractorLens);
      const avgDistractorLen = distractorLens.reduce((sum, len) => sum + len, 0) / distractorLens.length;

      if (maxDistractorLen === 0 || correctLen > maxDistractorLen * 1.5) return true;
      if (minDistractorLen > 0 && correctLen < minDistractorLen * 0.5) return true;
      if (avgDistractorLen > 0 && correctLen < avgDistractorLen * 0.55) return true;
      return false;
    };

    const rewriteBalancedQuestion = async (q) => {
      try {
        const allLens = q.options.map((o) => o.trim().length).filter((n) => n > 0);
        const avgLen = allLens.length > 0 ? Math.round(allLens.reduce((a, b) => a + b, 0) / allLens.length) : 50;
        const targetMin = Math.max(15, Math.round(avgLen * 0.8));
        const targetMax = Math.max(targetMin + 12, Math.round(avgLen * 1.2));

        const rewriteResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Rewrite the 4 answer options for this ${targetLanguage} multiple-choice question so all 4 options are balanced in length and style while preserving exact factual accuracy.

Question: ${q.text}
Current correct answer: ${q.options[q.correctIndex]}
Current options: ${JSON.stringify(q.options)}
${q.sourceSnippet ? `Source evidence: "${q.sourceSnippet}"` : ''}

Target character length per option: roughly ${targetMin}–${targetMax} characters (within 15–20% of each other).`,
          config: {
            systemInstruction: `You are an expert psychometric editor balancing multiple-choice options in ${targetLanguage}.
Rules:
1. Keep the question meaning and factual answer intact.
2. Return exactly 4 options where the correct option and all 3 distractors have roughly equal character and word counts (within 15-20% variance).
3. Each distractor must reflect a realistic student misconception using similar vocabulary and grammatical structure as the correct answer.
4. NEVER use "Barchasi to'g'ri", "Hech biri", "All of the above", or "None of the above".
5. Set correctIndex (0-3) to the single factually accurate option.
6. Use straight apostrophes (') for Uzbek o' and g'.`,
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
          ? parsedRewrite.options.map((opt) => (typeof opt === 'string' ? opt.trim() : '')).filter(Boolean)
          : [];
        const rewrittenIdx = Number(parsedRewrite?.correctIndex);

        if (
          rewrittenOptions.length === 4 &&
          Number.isInteger(rewrittenIdx) &&
          rewrittenIdx >= 0 &&
          rewrittenIdx < 4 &&
          !rewrittenOptions.some((opt) => forbiddenMetaOptionPattern.test(opt))
        ) {
          return {
            ...q,
            options: rewrittenOptions,
            correctIndex: rewrittenIdx,
          };
        }
      } catch (rewriteErr) {
        console.warn('[Vercel AI Generator] Option balance rewrite skipped:', rewriteErr);
      }
      return q;
    };

    const shuffleQuestionOptions = (q) => {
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

    const balancedQuestions = await Promise.all(
      rawQuestions.map((item) =>
        needsOptionRewrite(item.options, item.correctIndex) ? rewriteBalancedQuestion(item) : Promise.resolve(item)
      )
    );
    const questions = balancedQuestions.map(shuffleQuestionOptions);

    const summary = {
      total: questions.length,
      difficultyCounts: {
        oson: questions.filter((q) => q.difficulty === 'oson').length,
        orta: questions.filter((q) => q.difficulty === 'orta').length,
        qiyin: questions.filter((q) => q.difficulty === 'qiyin').length,
      },
    };

    return res.status(200).json({ success: true, questions, summary });
  } catch (error) {
    console.error('[Vercel AI Generator] Gemini API error:', error);
    const status = Number(error?.status || error?.code);
    const msg = String(error?.message || '');

    if (status === 403 || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || status === 400) {
      return res.status(status === 400 ? 400 : 403).json({
        error: "GEMINI_API_KEY yaroqsiz yoki ruxsat berilmagan. Vercel Environment Variables bo'limidan kalitni tekshiring.",
      });
    }
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      return res.status(429).json({
        error: "AI so'rovlar limiti tugadi (429). Birozdan so'ng qayta urinib ko'ring.",
      });
    }
    if (status === 503 || msg.includes('UNAVAILABLE') || msg.includes('"code":503')) {
      return res.status(503).json({
        error: "AI xizmati hozir band (503). Iltimos bir necha soniyadan so'ng qayta urinib ko'ring.",
      });
    }

    return res.status(500).json({
      error: "Savollarni yaratishda server xatosi yuz berdi. Qaytadan urinib ko'ring.",
    });
  }
}
