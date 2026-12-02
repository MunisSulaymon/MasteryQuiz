import { ExamQuestion } from '../types';

export type HemisParseErrorCode = 'invalidFormat' | 'optionsCount' | 'noCorrect';

export interface ParseError {
  line: number;
  message: string;
  code: HemisParseErrorCode;
  questionNumber: number;
  count?: number;
}

export interface ParseResult {
  questions: Partial<ExamQuestion>[];
  errors: ParseError[];
}

export const parseHemisText = (text: string): ParseResult => {
  const questions: Partial<ExamQuestion>[] = [];
  const errors: ParseError[] = [];

  if (!text.trim()) return { questions, errors };

  const normalizedLineEndings = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const questionChunks = normalizedLineEndings.split('++++');

  questionChunks.forEach((chunk, chunkIdx) => {
    const trimmedChunk = chunk.trim();
    if (!trimmedChunk) return;

    const parts = trimmedChunk.split('====').map((p) => p.trim());
    const startIdx = normalizedLineEndings.indexOf(chunk);
    const lineNum =
      startIdx >= 0 ? normalizedLineEndings.substring(0, startIdx).split('\n').length : 1;
    const questionNumber = chunkIdx + 1;

    // Preserve both legacy (o', g', sh, ch) and 2026 Uzbek Latin (ö, ğ, ş, ç) characters verbatim
    if (parts.length < 2) {
      errors.push({
        line: lineNum,
        code: 'invalidFormat',
        questionNumber,
        message: `Savol ${questionNumber}: Notöğri format yoki variantlar yetişmayapti.`,
      });
      return;
    }

    const stem = parts[0];
    const optionsRaw = parts.slice(1);

    const options: string[] = [];
    let correctIndex = -1;

    optionsRaw.forEach((opt, optIdx) => {
      if (opt.startsWith('#')) {
        correctIndex = optIdx;
        options.push(opt.substring(1).trim());
      } else {
        options.push(opt);
      }
    });

    if (options.length !== 4) {
      errors.push({
        line: lineNum,
        code: 'optionsCount',
        questionNumber,
        count: options.length,
        message: `Savol ${questionNumber}: Variantlar soni 4 ta bölişi kerak (hozir ${options.length} ta).`,
      });
    }

    if (correctIndex === -1) {
      errors.push({
        line: lineNum,
        code: 'noCorrect',
        questionNumber,
        message: `Savol ${questionNumber}: Töğri javob belgilanmagan (# bilan boşlang).`,
      });
    }

    questions.push({
      text: stem,
      options: options.slice(0, 4),
      correctIndex,
      difficulty: 'orta',
      topic: null,
      source_platform: 'exam',
      origin: 'hemis-import',
    });
  });

  return { questions, errors };
};
