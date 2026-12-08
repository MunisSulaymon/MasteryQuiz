import { parseHemisText } from './hemisParser';

export const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export const SUPPORTED_IMPORT_EXTENSIONS = ['.txt', '.csv', '.json', '.pdf', '.docx'] as const;
export type SupportedImportExtension = (typeof SUPPORTED_IMPORT_EXTENSIONS)[number];

export type FileExtractionErrorCode =
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_TYPE'
  | 'EMPTY_TEXT'
  | 'READ_FAILED';

export class FileExtractionError extends Error {
  code: FileExtractionErrorCode;

  constructor(code: FileExtractionErrorCode, message?: string) {
    super(message || code);
    this.name = 'FileExtractionError';
    this.code = code;
  }
}

export function getFileExtension(fileName: string): string {
  const lower = (fileName || '').trim().toLowerCase();
  const lastDot = lower.lastIndexOf('.');
  if (lastDot === -1) return '';
  return lower.slice(lastDot);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isLikelyHemisFormat(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  if (!trimmed.includes('++++') || !trimmed.includes('====')) return false;

  const parsed = parseHemisText(trimmed);
  return parsed.questions.some(
    (q) =>
      typeof q.text === 'string' &&
      q.text.trim().length > 0 &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      typeof q.correctIndex === 'number' &&
      q.correctIndex >= 0
  );
}

function readPlainTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const cleaned = result.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      resolve(cleaned);
    };
    reader.onerror = () => {
      reject(new FileExtractionError('READ_FAILED', reader.error?.message || 'Failed to read text file'));
    };
    reader.readAsText(file, 'UTF-8');
  });
}

async function extractDocxText(file: File): Promise<string> {
  const mammothModule = await import('mammoth');
  const mammoth = (mammothModule as unknown as { default?: typeof mammothModule }).default ?? mammothModule;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return (result?.value || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
}

async function extractPdfText(file: File): Promise<string> {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);

  if (pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  try {
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';
      let lastY: number | null = null;

      for (const rawItem of textContent.items as PdfTextItemLike[]) {
        const str = typeof rawItem?.str === 'string' ? rawItem.str : '';
        const y = Array.isArray(rawItem?.transform) ? rawItem.transform[5] : null;

        if (lastY !== null && y !== null && Math.abs(y - lastY) > 3) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = str;
        } else if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
          currentLine += ` ${str}`;
        } else {
          currentLine += str;
        }

        if (y !== null) {
          lastY = y;
        }

        if (rawItem?.hasEOL) {
          if (currentLine.trim()) {
            lines.push(currentLine.trim());
          }
          currentLine = '';
          lastY = null;
        }
      }

      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const pageText = lines.join('\n').trim();
      if (pageText) {
        pageTexts.push(pageText);
      }
    }

    return pageTexts.join('\n\n').trim();
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }
}

export async function extractTextFromFile(
  file: File
): Promise<{ text: string; extension: SupportedImportExtension }> {
  if (!file) {
    throw new FileExtractionError('READ_FAILED');
  }

  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new FileExtractionError('FILE_TOO_LARGE');
  }

  const ext = getFileExtension(file.name);
  if (!SUPPORTED_IMPORT_EXTENSIONS.includes(ext as SupportedImportExtension)) {
    throw new FileExtractionError('UNSUPPORTED_TYPE');
  }

  const typedExt = ext as SupportedImportExtension;
  let extracted = '';

  try {
    if (typedExt === '.txt' || typedExt === '.csv' || typedExt === '.json') {
      extracted = await readPlainTextFile(file);
    } else if (typedExt === '.docx') {
      extracted = await extractDocxText(file);
    } else if (typedExt === '.pdf') {
      extracted = await extractPdfText(file);
    }
  } catch (err) {
    if (err instanceof FileExtractionError) throw err;
    throw new FileExtractionError(
      'READ_FAILED',
      err instanceof Error ? err.message : 'Unable to parse uploaded file'
    );
  }

  if (!extracted || !extracted.trim()) {
    throw new FileExtractionError('EMPTY_TEXT');
  }

  return {
    text: extracted.trim(),
    extension: typedExt,
  };
}
