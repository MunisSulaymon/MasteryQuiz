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
      systemInstruction: `You are an expert academic professor creating university-grade multiple-choice exam questions in ${targetLanguage}.
Rules:
1. Base every question strictly on the provided source material.
2. Provide exactly 4 distinct, plausible options per question (no option prefixes like "A)" or "#").
3. Set correctIndex to the 0-based index (0, 1, 2, or 3) of the single correct option, and vary correctIndex naturally across questions.
4. Use difficulty values strictly from: "oson", "orta", "qiyin" (matching target difficulty "${targetDifficulty}" primarily).
5. Use bloomsLevel values strictly from: "Remember", "Understand", "Apply", "Analyze".
6. Provide a concise topic label, a confidenceScore integer (70-100), and a brief sourceReference quote from the text.
7. When writing in Uzbek, use straight apostrophes (') for o' and g'.`,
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
                sourceReference: {
                  type: Type.STRING,
                  description: 'Short supporting quote or phrase from the source text.',
                },
              },
              required: ['text', 'options', 'correctIndex', 'difficulty'],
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

    const questions = rawList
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

        return {
          text: questionText,
          options,
          correctIndex,
          difficulty: qDiff,
          topic: typeof q?.topic === 'string' && q.topic.trim() ? q.topic.trim() : null,
          bloomsLevel,
          confidenceScore,
          sourceReference:
            typeof q?.sourceReference === 'string' && q.sourceReference.trim() ? q.sourceReference.trim() : undefined,
          source_platform: 'exam',
          createdBy: 'ai',
          timesUsed: 0,
          timesCorrect: 0,
          timesIncorrect: 0,
        };
      })
      .filter(Boolean);

    if (questions.length === 0) {
      return res
        .status(500)
        .json({ error: "AI savollarni yarata olmadi. Iltimos matnni tekshirib qayta urinib ko'ring." });
    }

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
