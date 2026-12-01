import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  Loader2,
  Copy,
  Check,
  RotateCcw,
  Brain,
  AlertTriangle,
  Info,
  Save,
  CheckCircle2,
} from 'lucide-react';
import { formatPackToHemis } from '../../utils/hemisFormatter';
import { ExamQuestion } from '../../types';
import { M3Button, M3Card, M3Chip } from '../m3/M3Primitives';

interface HEMISTextGeneratorProps {
  onSave?: (questions: ExamQuestion[]) => Promise<void>;
  isLoading?: boolean;
}

const MIN_CHARS = 50;

const HEMISTextGenerator = React.memo(function HEMISTextGenerator({
  onSave,
  isLoading: globalLoading,
}: HEMISTextGeneratorProps) {
  const [sourceText, setSourceText] = useState('');
  const [questionCount, setQuestionCount] = useState(10);
  const [difficulty, setDifficulty] = useState('orta');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedText, setGeneratedText] = useState<string>('');
  const [generatedQuestions, setGeneratedQuestions] = useState<ExamQuestion[]>([]);
  const [copied, setCopied] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const trimmedLength = sourceText.trim().length;
  const remainingChars = Math.max(0, MIN_CHARS - trimmedLength);

  const handleGenerate = async () => {
    if (trimmedLength < MIN_CHARS) {
      setError('Matn juda qisqa. Kamida 50 ta belgi kerak.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setGeneratedText('');

    try {
      const response = await fetch('/api/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText,
          numQuestions: questionCount,
          difficulty: difficulty,
          language: 'Uzbek',
        }),
      });

      if (!response.ok) {
        const resText = await response.text();
        let errorData;
        try {
          errorData = JSON.parse(resText);
        } catch {
          throw new Error(`Server xatosi (${response.status})`);
        }
        throw new Error(errorData.error || 'Savollarni yaratishda xatolik yuz berdi.');
      }

      const data = await response.json();
      const questions = data.questions as ExamQuestion[];

      const enrichedQuestions = questions.map((q) => ({
        ...q,
        id: Math.random().toString(36).substring(2, 11),
        origin: 'ai-generated' as const,
        createdAt: new Date().toISOString(),
      }));

      setGeneratedQuestions(enrichedQuestions);

      const hemisText = formatPackToHemis(enrichedQuestions);
      setGeneratedText(hemisText);
      setIsSaved(false);
    } catch (err: any) {
      console.error('HEMIS Generation failed:', err);
      setError(err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = () => {
    if (!generatedText) return;
    navigator.clipboard.writeText(generatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReset = () => {
    setSourceText('');
    setGeneratedText('');
    setGeneratedQuestions([]);
    setError(null);
    setIsSaved(false);
  };

  const handleSave = async () => {
    if (onSave && generatedQuestions.length > 0) {
      await onSave(generatedQuestions);
      setIsSaved(true);
    }
  };

  return (
    <div className="space-y-6">
      <M3Card variant="elevated" className="p-6 sm:p-8">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="w-12 h-12 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[16px] flex items-center justify-center shrink-0">
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <h2 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">HEMIS Matn Generator</h2>
            <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              Matndan HEMIS formatidagi xom matn yaratish
            </p>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {!generatedText ? (
            <motion.div
              key="input-form"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="space-y-5"
            >
              <div className="space-y-2">
                <div className="relative">
                  <textarea
                    value={sourceText}
                    onChange={(e) => {
                      setSourceText(e.target.value);
                      if (error) setError(null);
                    }}
                    aria-label="HEMIS uchun manba matn"
                    aria-describedby="hemis-source-hint"
                    placeholder="Darslik, ma'ruza matni yoki qaydlarni shu yerga joylang..."
                    className="w-full h-72 sm:h-80 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[20px] p-5 text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/55 outline-none focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)] resize-none transition-colors"
                  />
                </div>
                <div
                  id="hemis-source-hint"
                  className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs font-semibold"
                >
                  <span
                    className={
                      sourceText.length > 0 && remainingChars > 0
                        ? 'text-amber-700 dark:text-amber-400'
                        : remainingChars === 0
                          ? 'text-[var(--md-sys-color-success)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)]'
                    }
                  >
                    {remainingChars > 0
                      ? `Kamida ${MIN_CHARS} ta belgi kiriting (yana ${remainingChars} ta kerak)`
                      : 'Matn yetarli — HEMIS savollari yaratish uchun tayyor'}
                  </span>
                  <span className="text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    {trimmedLength} / {MIN_CHARS}+ belgi
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-5 p-5 bg-[var(--md-sys-color-surface-container)] rounded-[20px] border border-[var(--md-sys-color-outline-variant)]/40">
                <div className="flex-1 min-w-[200px]">
                  <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2">
                    Savollar soni
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {[5, 10, 15, 20].map((count) => (
                      <M3Chip
                        key={count}
                        selected={questionCount === count}
                        onClick={() => setQuestionCount(count)}
                        className="tabular-nums"
                      >
                        {count}
                      </M3Chip>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2">
                    Qiyinchilik
                  </label>
                  <div className="flex gap-2 flex-wrap">
                    {['oson', 'orta', 'qiyin'].map((lvl) => (
                      <M3Chip key={lvl} selected={difficulty === lvl} onClick={() => setDifficulty(lvl)}>
                        {lvl === 'orta' ? "O'rta" : lvl.charAt(0).toUpperCase() + lvl.slice(1)}
                      </M3Chip>
                    ))}
                  </div>
                </div>

                <M3Button
                  variant="filled"
                  size="lg"
                  onClick={handleGenerate}
                  disabled={isGenerating || !sourceText.trim()}
                  title={
                    remainingChars > 0
                      ? `Kamida ${MIN_CHARS} ta belgi kiriting (yana ${remainingChars} ta kerak)`
                      : undefined
                  }
                  icon={
                    isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />
                  }
                >
                  {isGenerating ? 'Yaratilmoqda...' : 'Yaratish'}
                </M3Button>
              </div>

              {error && (
                <div className="flex gap-2.5 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] bg-[var(--md-sys-color-error-container)] p-4 rounded-[16px]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <p>{error}</p>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="result-area"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between px-1">
                <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  HEMIS Formatidagi Matn
                </span>
                <button
                  type="button"
                  onClick={() => setGeneratedText('')}
                  className="text-xs font-semibold text-[var(--md-sys-color-primary)] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Qaytadan tahrirlash
                </button>
              </div>

              <div className="relative">
                <textarea
                  readOnly
                  aria-label="Generatsiya qilingan HEMIS matni"
                  value={generatedText}
                  className="w-full h-96 bg-[#0f172a] text-emerald-300 font-mono text-sm p-6 rounded-[20px] border border-[var(--md-sys-color-outline-variant)]/40 focus:outline-none leading-relaxed resize-none"
                />
                <div className="absolute top-4 right-4">
                  <div className="px-3 py-1 bg-white/10 rounded-full text-[11px] font-semibold text-white/75 uppercase tracking-wider backdrop-blur-xs">
                    Read Only
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <M3Button
                  variant="outlined"
                  size="lg"
                  onClick={handleReset}
                  icon={<RotateCcw className="w-4 h-4" />}
                  className="flex-1"
                >
                  Yangi yaratish
                </M3Button>
                <M3Button
                  variant={isSaved ? 'tonal' : 'outlined'}
                  size="lg"
                  onClick={handleSave}
                  disabled={globalLoading || isSaved}
                  icon={
                    globalLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isSaved ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Save className="w-5 h-5" />
                    )
                  }
                  className="flex-1"
                >
                  {isSaved ? 'Saqlandi' : 'Saqlash (Packs)'}
                </M3Button>
                <M3Button
                  variant="filled"
                  size="lg"
                  onClick={handleCopy}
                  icon={copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                  className="flex-[1.5]"
                >
                  {copied ? 'Nusxalandi!' : 'Nusxalash (Clipboard)'}
                </M3Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </M3Card>

      {/* Info Boxes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <M3Card variant="elevated" className="p-5 flex gap-3.5">
          <div className="w-10 h-10 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[12px] flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" />
          </div>
          <div>
            <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1">
              Bu nima?
            </h4>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              Bu vosita HEMIS tizimi uchun tayyor savol matnini generatsiya qiladi. Siz savollarni saqlab
              o&apos;tirmasdan, to&apos;g&apos;ridan-to&apos;g&apos;ri nusxalab HEMISga yuklashingiz mumkin.
            </p>
          </div>
        </M3Card>
        <M3Card variant="elevated" className="p-5 flex gap-3.5">
          <div className="w-10 h-10 bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-[12px] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1">
              Muhim
            </h4>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
              Generatsiya qilingan matn formatini o&apos;zgartirmang (
              <code className="text-[var(--md-sys-color-error)] font-bold">====</code> va{' '}
              <code className="text-[var(--md-sys-color-error)] font-bold">++++</code> belgilari muhim).
            </p>
          </div>
        </M3Card>
      </div>
    </div>
  );
});

export default HEMISTextGenerator;
