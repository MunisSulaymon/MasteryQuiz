import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Brain,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Save,
  Trash2,
  RotateCcw,
  Sparkles,
  Info,
  ChevronDown,
  Edit2,
  Check,
} from 'lucide-react';
import { ExamQuestion } from '../../types';
import { M3Button, M3Card, M3Slider } from '../m3/M3Primitives';

interface AIGeneratorProps {
  onSave: (questions: ExamQuestion[]) => Promise<void>;
  isLoading: boolean;
}

interface MetaSummary {
  total: number;
  difficultyCounts: {
    oson: number;
    orta: number;
    qiyin: number;
  };
}

const getHash = (str: string) => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
};

const MIN_CHARS = 50;

export default function AIGenerator({ onSave, isLoading: globalLoading }: AIGeneratorProps) {
  const [sourceText, setSourceText] = useState('');
  const [questionCount, setQuestionCount] = useState(15);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<{
    questions: ExamQuestion[];
    summary: MetaSummary;
    saved?: boolean;
  } | null>(null);
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [expandedSources, setExpandedSources] = useState<Set<string>>(new Set());
  const [cachedResult, setCachedResult] = useState<any>(null);

  const [selectedDifficulty, setSelectedDifficulty] = useState('orta');
  const [selectedLanguage, setSelectedLanguage] = useState('Uzbek');

  const trimmedLength = sourceText.trim().length;
  const remainingChars = Math.max(0, MIN_CHARS - trimmedLength);

  const handleGenerate = async (useCached = false) => {
    if (!useCached && trimmedLength < MIN_CHARS) {
      setError('Matn juda qisqa. Kamida 50 ta belgi kerak.');
      return;
    }

    if (useCached && cachedResult) {
      setGeneratedResult(cachedResult.data);
      setSelectedIndexes(new Set(cachedResult.data.questions.map((_: any, i: number) => i)));
      return;
    }

    setIsGenerating(true);
    setError(null);
    try {
      console.log('Calling /api/generate-questions...');
      const response = await fetch('/api/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sourceText,
          numQuestions: questionCount,
          difficulty: selectedDifficulty,
          language: selectedLanguage,
        }),
      });

      const resText = await response.text();
      console.log('API Response status:', response.status);

      if (!response.ok) {
        console.error('API Error Response:', resText);
        let errorData;
        try {
          errorData = JSON.parse(resText);
        } catch {
          throw new Error(`Server xatosi (${response.status}): ${resText.substring(0, 100) || "Bo'sh xabar"}`);
        }

        const internalError = errorData.error || '';
        if (internalError.toLowerCase().includes('api key') || internalError.toLowerCase().includes('kalit')) {
          throw new Error(
            "API kaliti muammosi. Iltimos administrator bilan bog'laning yoki sozlamalardan kalitni tekshiring."
          );
        }

        throw new Error(errorData.error || `Sorov muvaffaqiyatsiz tugadi (${response.status})`);
      }

      let data;
      try {
        data = JSON.parse(resText);
      } catch {
        console.error('Failed to parse JSON response:', resText);
        throw new Error("Serverdan noto'g'ri formatda javob keldi. Iltimos qaytadan urinib ko'ring.");
      }

      const enrichedQuestions = data.questions.map((q: any) => ({
        ...q,
        id: Math.random().toString(36).substring(2, 11),
        origin: 'ai-generated',
        sourceText: sourceText.substring(0, 500),
        createdAt: new Date().toISOString(),
        timesUsed: 0,
        timesCorrect: 0,
        timesIncorrect: 0,
        aiReviewed: false,
      }));

      const summary = data.summary || {
        total: enrichedQuestions.length,
        difficultyCounts: {
          oson: enrichedQuestions.filter((q: any) => q.difficulty === 'oson').length,
          orta: enrichedQuestions.filter((q: any) => q.difficulty === 'orta').length || enrichedQuestions.length,
          qiyin: enrichedQuestions.filter((q: any) => q.difficulty === 'qiyin').length,
        },
      };

      const finalResult = { questions: enrichedQuestions, summary };
      setGeneratedResult(finalResult);
      setSelectedIndexes(new Set(enrichedQuestions.map((_: any, i: number) => i)));
      setExpandedSources(new Set());

      const hash = getHash(sourceText);
      localStorage.setItem(
        `ai_cache_${hash}`,
        JSON.stringify({
          data: finalResult,
          timestamp: Date.now(),
        })
      );
    } catch (err: any) {
      console.error('API call failed:', err);
      setError(err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSelected = async () => {
    if (!generatedResult) return;
    const toSave = generatedResult.questions.filter((_, i) => selectedIndexes.has(i));
    await onSave(toSave);
    setGeneratedResult((prev) => (prev ? { ...prev, saved: true } : null));
  };

  const handleYanaSavollar = () => {
    setGeneratedResult(null);
    setSourceText('');
    setCachedResult(null);
    setExpandedSources(new Set());
  };

  useEffect(() => {
    if (sourceText.length > 100 && !generatedResult) {
      const hash = getHash(sourceText);
      const cached = localStorage.getItem(`ai_cache_${hash}`);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          const age = Date.now() - parsed.timestamp;
          if (age < 7 * 24 * 60 * 60 * 1000) {
            setCachedResult(parsed);
          } else {
            setCachedResult(null);
          }
        } catch {
          setCachedResult(null);
        }
      } else {
        setCachedResult(null);
      }
    }
  }, [sourceText, generatedResult]);

  const toggleSelection = (idx: number) => {
    const next = new Set(selectedIndexes);
    if (next.has(idx)) next.delete(idx);
    else next.add(idx);
    setSelectedIndexes(next);
  };

  const toggleSource = (key: string) => {
    setExpandedSources((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const updateQuestion = (idx: number, updates: Partial<ExamQuestion>) => {
    if (!generatedResult) return;
    const nextQuestions = [...generatedResult.questions];
    nextQuestions[idx] = { ...nextQuestions[idx], ...updates };
    setGeneratedResult({ ...generatedResult, questions: nextQuestions });
  };

  return (
    <div className="space-y-6">
      <AnimatePresence mode="wait">
        {!generatedResult ? (
          <motion.div
            key="input"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="space-y-6"
          >
            <M3Card variant="elevated" className="p-6 sm:p-8">
              <div className="flex items-center gap-3.5 mb-6">
                <div className="w-12 h-12 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[16px] flex items-center justify-center shrink-0">
                  <Brain className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">AI Savol Generatori</h2>
                  <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    Matndan avtomatik savol yaratish
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="relative">
                    <textarea
                      value={sourceText}
                      onChange={(e) => {
                        setSourceText(e.target.value);
                        if (error) setError(null);
                      }}
                      aria-label="Manba matn"
                      aria-describedby="ai-source-hint"
                      placeholder="Ma'ruza matni, maqola yoki darslikdan parcha joylang..."
                      className="w-full h-72 sm:h-80 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[20px] p-5 text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/55 outline-none focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)] resize-none transition-colors"
                    />
                  </div>
                  <div
                    id="ai-source-hint"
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
                        : 'Matn yetarli — savol yaratish uchun tayyor'}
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
                    <div className="flex items-center gap-3">
                      <M3Slider
                        min={5}
                        max={30}
                        value={questionCount}
                        onChange={setQuestionCount}
                        ariaLabel="Savollar soni"
                      />
                      <span className="text-sm font-bold text-[var(--md-sys-color-primary)] w-8 text-right tabular-nums">
                        {questionCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div>
                      <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-1.5">
                        Qiyinchilik
                      </label>
                      <select
                        aria-label="Qiyinchilik darajasi"
                        value={selectedDifficulty}
                        onChange={(e) => setSelectedDifficulty(e.target.value)}
                        className="bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-[12px] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--md-sys-color-primary)]"
                      >
                        <option value="oson">Oson</option>
                        <option value="orta">O&apos;rta</option>
                        <option value="qiyin">Qiyin</option>
                      </select>
                    </div>
                    <div>
                      <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-1.5">
                        Til
                      </label>
                      <select
                        aria-label="Savollar tili"
                        value={selectedLanguage}
                        onChange={(e) => setSelectedLanguage(e.target.value)}
                        className="bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-[12px] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--md-sys-color-primary)]"
                      >
                        <option value="Uzbek">O&apos;zbek</option>
                        <option value="English">English</option>
                        <option value="Russian">Русский</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    {cachedResult && (
                      <M3Button
                        variant="outlined"
                        onClick={() => handleGenerate(true)}
                        icon={<RotateCcw className="w-4 h-4" />}
                      >
                        Tayyorni yuklash
                      </M3Button>
                    )}
                    <M3Button
                      variant="filled"
                      onClick={() => handleGenerate()}
                      disabled={isGenerating || !sourceText.trim()}
                      title={
                        remainingChars > 0
                          ? `Kamida ${MIN_CHARS} ta belgi kiriting (yana ${remainingChars} ta kerak)`
                          : undefined
                      }
                      className="flex-1 sm:flex-none"
                      icon={
                        isGenerating ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Sparkles className="w-4 h-4" />
                        )
                      }
                    >
                      {isGenerating ? 'Yaratilmoqda...' : 'Savollarni yaratish'}
                    </M3Button>
                  </div>
                </div>

                {error && (
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="flex gap-2.5 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] bg-[var(--md-sys-color-error-container)] p-4 rounded-[16px]"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <p>{error}</p>
                  </motion.div>
                )}
              </div>
            </M3Card>

            {/* AI Tips */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <M3Card variant="elevated" className="p-5">
                <div className="w-10 h-10 bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] rounded-[12px] flex items-center justify-center mb-3.5">
                  <Info className="w-5 h-5" />
                </div>
                <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1.5">
                  Sifatli matn
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                  Kamida 200-300 so&apos;zdan iborat aniq ma&apos;lumotli matndan foydalaning.
                </p>
              </M3Card>
              <M3Card variant="elevated" className="p-5">
                <div className="w-10 h-10 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[12px] flex items-center justify-center mb-3.5">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1.5">
                  Bloom taksonomiyasi
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                  AI savollarni xotira, tushunish va qo&apos;llash darajalarida taqsimlaydi.
                </p>
              </M3Card>
              <M3Card variant="elevated" className="p-5">
                <div className="w-10 h-10 bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-[12px] flex items-center justify-center mb-3.5">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1.5">
                  Qayta yaratish
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                  Natija qoniqtirmasa, matnni tahrirlab qaytadan urinib ko&apos;ring.
                </p>
              </M3Card>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="preview"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-6 pb-20"
          >
            {/* Summary Bar */}
            <div
              className={`p-5 sm:p-6 rounded-[24px] shadow-[var(--md-sys-elevation-2)] flex flex-col md:flex-row items-center justify-between gap-4 ${
                generatedResult.saved
                  ? 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]'
                  : 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
              }`}
            >
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider opacity-80">
                  {generatedResult.saved ? 'Muvaffaqiyatli saqlandi' : 'Natija'}
                </h4>
                <p className="font-bold text-lg tabular-nums">
                  {generatedResult.saved
                    ? `${selectedIndexes.size} ta savol to'plamga qo'shildi`
                    : `${generatedResult.summary.total} ta savol yaratildi`}
                </p>
              </div>
              {!generatedResult.saved && (
                <div className="flex gap-4 tabular-nums">
                  <div className="text-center px-4 border-r border-current/20">
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">Oson</p>
                    <p className="font-bold text-lg">{generatedResult.summary.difficultyCounts.oson}</p>
                  </div>
                  <div className="text-center px-4 border-r border-current/20">
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">O&apos;rta</p>
                    <p className="font-bold text-lg">{generatedResult.summary.difficultyCounts.orta}</p>
                  </div>
                  <div className="text-center px-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">Qiyin</p>
                    <p className="font-bold text-lg">{generatedResult.summary.difficultyCounts.qiyin}</p>
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                {generatedResult.saved ? (
                  <M3Button variant="elevated" size="sm" onClick={handleYanaSavollar}>
                    Yana savollar
                  </M3Button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGeneratedResult(null)}
                    className="px-4 py-2 bg-white/15 hover:bg-white/25 rounded-full text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Bekor qilish
                  </button>
                )}
              </div>
            </div>

            {/* Questions List */}
            <div className="space-y-4">
              {generatedResult.questions.map((q, idx) => {
                const isSelected = selectedIndexes.has(idx);
                const sourceKey = q.id || String(idx);
                const snippetText = q.sourceSnippet || q.sourceReference;
                const isSourceOpen = expandedSources.has(sourceKey);
                return (
                  <motion.div
                    key={idx}
                    layout
                    className={`rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] border-2 overflow-hidden transition-all shadow-[var(--md-sys-elevation-1)] ${
                      isSelected
                        ? 'border-[var(--md-sys-color-primary)]/45'
                        : 'border-[var(--md-sys-color-outline-variant)]/40 opacity-60'
                    }`}
                  >
                    <div className="p-5 sm:p-7">
                      <div className="flex items-start gap-3.5">
                        <button
                          type="button"
                          onClick={() => toggleSelection(idx)}
                          aria-label={`Savol ${idx + 1} ni tanlash`}
                          className={`mt-1 w-6 h-6 rounded-[8px] flex items-center justify-center transition-colors border-2 shrink-0 cursor-pointer m3-focus-ring ${
                            isSelected
                              ? 'bg-[var(--md-sys-color-primary)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                              : 'bg-transparent border-[var(--md-sys-color-outline)] text-transparent'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>

                        <div className="flex-1 space-y-5 min-w-0">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                                Savol {idx + 1}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                                  q.difficulty === 'oson'
                                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                                    : q.difficulty === 'orta'
                                      ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                                      : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                                }`}
                              >
                                {q.difficulty}
                              </span>
                              {q.bloomsLevel && (
                                <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] text-[11px] font-semibold uppercase">
                                  {q.bloomsLevel}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {editingIndex === idx ? (
                                <button
                                  type="button"
                                  aria-label="Tahrirlashni tugatish"
                                  onClick={() => setEditingIndex(null)}
                                  className="p-2 text-[var(--md-sys-color-success)] hover:bg-[var(--md-sys-color-success-container)]/50 rounded-full transition-colors cursor-pointer"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  aria-label="Savolni tahrirlash"
                                  onClick={() => setEditingIndex(idx)}
                                  className="p-2 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/40 rounded-full transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                aria-label="Savolni olib tashlash"
                                onClick={() => {
                                  const nextQuestions = generatedResult.questions.filter((_, i) => i !== idx);
                                  setGeneratedResult({ ...generatedResult, questions: nextQuestions });
                                  const nextSelected = new Set(selectedIndexes);
                                  nextSelected.delete(idx);
                                  setSelectedIndexes(nextSelected);
                                }}
                                className="p-2 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/40 rounded-full transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {editingIndex === idx ? (
                            <textarea
                              value={q.text}
                              onChange={(e) => updateQuestion(idx, { text: e.target.value })}
                              className="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[14px] p-4 text-sm font-semibold text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)] leading-relaxed"
                              rows={3}
                            />
                          ) : (
                            <h3 className="font-semibold text-[var(--md-sys-color-on-surface)] leading-relaxed text-base sm:text-lg">
                              {q.text}
                            </h3>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {q.options.map((opt, i) => {
                              const isCorrect = i === q.correctIndex;
                              return (
                                <div
                                  key={i}
                                  className={`group relative p-3.5 rounded-[16px] text-xs sm:text-sm flex items-center gap-3 transition-all border ${
                                    isCorrect
                                      ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-semibold border-[var(--md-sys-color-success)]/35'
                                      : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-transparent'
                                  }`}
                                >
                                  <div
                                    className={`w-6 h-6 rounded-[8px] flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                      isCorrect
                                        ? 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]'
                                        : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                                    }`}
                                  >
                                    {String.fromCharCode(65 + i)}
                                  </div>
                                  {editingIndex === idx ? (
                                    <input
                                      value={opt}
                                      onChange={(e) => {
                                        const nextOptions = [...q.options];
                                        nextOptions[i] = e.target.value;
                                        updateQuestion(idx, { options: nextOptions });
                                      }}
                                      className="w-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] rounded-[8px] px-2 py-1 text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
                                    />
                                  ) : (
                                    <span className="flex-1 pr-5">{opt}</span>
                                  )}
                                  {editingIndex === idx && (
                                    <button
                                      type="button"
                                      aria-label="To'g'ri javob sifatida belgilash"
                                      onClick={() => updateQuestion(idx, { correctIndex: i })}
                                      className={`p-1.5 rounded-[8px] transition-all cursor-pointer ${
                                        isCorrect
                                          ? 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]'
                                          : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                                      }`}
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                  )}
                                  {isCorrect && editingIndex !== idx && (
                                    <CheckCircle2 className="w-4 h-4 text-[var(--md-sys-color-success)] absolute right-3.5" />
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          <div className="pt-4 border-t border-[var(--md-sys-color-outline-variant)]/40 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] rounded-full text-[11px] font-semibold">
                                <Brain className="w-3 h-3" />
                                AI Generated
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-14 h-1.5 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[var(--md-sys-color-success)]"
                                    style={{ width: `${q.confidenceScore || 85}%` }}
                                  />
                                </div>
                                <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                                  Ishonch: {q.confidenceScore || 85}%
                                </span>
                              </div>
                            </div>
                            {snippetText && (
                              <button
                                type="button"
                                onClick={() => toggleSource(sourceKey)}
                                aria-expanded={isSourceOpen}
                                aria-controls={`ai-source-snippet-${sourceKey}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/40 transition-colors cursor-pointer m3-focus-ring"
                              >
                                <Info className="w-3.5 h-3.5" />
                                {isSourceOpen ? 'Manbani yopish' : 'Manba parcha'}
                                <ChevronDown
                                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                    isSourceOpen ? 'rotate-180' : ''
                                  }`}
                                />
                              </button>
                            )}
                          </div>

                          <AnimatePresence initial={false}>
                            {isSourceOpen && snippetText && (
                              <motion.div
                                id={`ai-source-snippet-${sourceKey}`}
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2, ease: 'easeOut' }}
                                className="overflow-hidden"
                              >
                                <div className="mt-3 p-3.5 rounded-[14px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/50 text-xs text-[var(--md-sys-color-on-surface-variant)] italic leading-relaxed">
                                  &ldquo;{snippetText}&rdquo;
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Bottom Frosted Glass Actions Overlay */}
            <div className="fixed bottom-20 md:bottom-5 left-0 md:left-[84px] right-0 px-4 sm:px-6 z-30 pointer-events-none">
              <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3 pointer-events-auto m3-glass-elevated p-2.5 rounded-[22px] shadow-[var(--md-sys-elevation-3)]">
                <M3Button
                  variant="outlined"
                  onClick={() => {
                    if (selectedIndexes.size === generatedResult.questions.length) setSelectedIndexes(new Set());
                    else setSelectedIndexes(new Set(generatedResult.questions.map((_, i) => i)));
                  }}
                >
                  {selectedIndexes.size === generatedResult.questions.length
                    ? 'Hammasini bekor qilish'
                    : 'Hammasini tanlash'}
                </M3Button>

                <M3Button
                  variant="filled"
                  size="lg"
                  onClick={handleSaveSelected}
                  disabled={globalLoading || selectedIndexes.size === 0}
                  icon={globalLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                >
                  Tanlanganlarni saqlash ({selectedIndexes.size})
                </M3Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
