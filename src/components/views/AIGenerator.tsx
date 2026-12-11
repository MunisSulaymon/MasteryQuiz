import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
import { useLanguage } from '../../context/LanguageContext';
import { TranslationKey } from '../../translations';
import { getTelegramInitData } from '../../services/telegramService';

interface AIGeneratorProps {
  onSave: (questions: ExamQuestion[]) => Promise<void>;
  isLoading: boolean;
  initialText?: string;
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
const MAX_CHARS = 25000;

interface GeneratedQuestionCardProps {
  q: ExamQuestion;
  idx: number;
  sourceKey: string;
  isSelected: boolean;
  isEditing: boolean;
  isSourceOpen: boolean;
  onToggleSelection: (idx: number) => void;
  onStartEdit: (idx: number | null) => void;
  onRemove: (idx: number) => void;
  onUpdate: (idx: number, updates: Partial<ExamQuestion>) => void;
  onToggleSource: (key: string) => void;
}

const GeneratedQuestionCard = React.memo(function GeneratedQuestionCard({
  q,
  idx,
  sourceKey,
  isSelected,
  isEditing,
  isSourceOpen,
  onToggleSelection,
  onStartEdit,
  onRemove,
  onUpdate,
  onToggleSource,
}: GeneratedQuestionCardProps) {
  const { t } = useLanguage();
  const snippetText = (q.sourceSnippet || q.sourceReference || '').trim();

  const difficultyLabel =
    q.difficulty === 'oson' || q.difficulty === 'orta' || q.difficulty === 'qiyin'
      ? t(`difficulty.${q.difficulty}` as TranslationKey)
      : q.difficulty;

  const bloomLabel =
    q.bloomsLevel === 'Remember' ||
    q.bloomsLevel === 'Understand' ||
    q.bloomsLevel === 'Apply' ||
    q.bloomsLevel === 'Analyze'
      ? t(`bloom.${q.bloomsLevel}` as TranslationKey)
      : q.bloomsLevel;

  return (
    <div
      className={`m3-list-item-opt rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] border-2 overflow-hidden transition-colors shadow-[var(--md-sys-elevation-1)] ${
        isSelected
          ? 'border-[var(--md-sys-color-primary)]/45'
          : 'border-[var(--md-sys-color-outline-variant)]/40 opacity-60'
      }`}
    >
      <div className="p-5 sm:p-7">
        <div className="flex items-start gap-3.5">
          <button
            type="button"
            onClick={() => onToggleSelection(idx)}
            aria-label={t('ai.selectQuestionAria', { num: idx + 1 })}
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
                  {t('ai.questionLabel', { num: idx + 1 })}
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
                  {difficultyLabel}
                </span>
                {q.bloomsLevel && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] text-[11px] font-semibold uppercase">
                    {bloomLabel}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {isEditing ? (
                  <button
                    type="button"
                    aria-label={t('ai.finishEditAria')}
                    onClick={() => onStartEdit(null)}
                    className="p-2 text-[var(--md-sys-color-success)] hover:bg-[var(--md-sys-color-success-container)]/50 rounded-full transition-colors cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={t('ai.editQuestionAria')}
                    onClick={() => onStartEdit(idx)}
                    className="p-2 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/40 rounded-full transition-colors cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t('ai.removeQuestionAria')}
                  onClick={() => onRemove(idx)}
                  className="p-2 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/40 rounded-full transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {isEditing ? (
              <textarea
                value={q.text}
                onChange={(e) => onUpdate(idx, { text: e.target.value })}
                className="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[14px] p-4 text-sm font-semibold text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)] leading-relaxed"
                rows={3}
              />
            ) : (
              <h3 className="font-semibold text-[var(--md-sys-color-on-surface)] leading-relaxed text-base sm:text-lg">
                {q.text}
              </h3>
            )}

            <div className="flex flex-col gap-2.5 w-full min-w-0">
              {q.options.map((opt, i) => {
                const isCorrect = i === q.correctIndex;
                return (
                  <div
                    key={i}
                    className={`group relative p-3.5 rounded-[16px] text-xs sm:text-sm flex items-center gap-3 transition-colors border w-full min-w-0 max-w-full ${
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
                    {isEditing ? (
                      <input
                        value={opt}
                        onChange={(e) => {
                          const nextOptions = [...q.options];
                          nextOptions[i] = e.target.value;
                          onUpdate(idx, { options: nextOptions });
                        }}
                        className="w-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] rounded-[8px] px-2 py-1 text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
                      />
                    ) : (
                      <span className="flex-1 pr-5">{opt}</span>
                    )}
                    {isEditing && (
                      <button
                        type="button"
                        aria-label={t('ai.markCorrectAria')}
                        onClick={() => onUpdate(idx, { correctIndex: i })}
                        className={`p-1.5 rounded-[8px] transition-colors cursor-pointer ${
                          isCorrect
                            ? 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]'
                            : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    )}
                    {isCorrect && !isEditing && (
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
                  {t('dashboard.aiGenerated')}
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-14 h-1.5 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--md-sys-color-success)]"
                      style={{ width: `${q.confidenceScore || 85}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    {t('dashboard.confidence', { score: q.confidenceScore || 85 })}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSource(sourceKey);
                }}
                aria-expanded={isSourceOpen}
                aria-controls={`ai-source-snippet-${sourceKey}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/40 transition-colors cursor-pointer m3-focus-ring shrink-0"
              >
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>{isSourceOpen ? t('dashboard.hideSource') : t('dashboard.sourceSnippet')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    isSourceOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {isSourceOpen && (
                <motion.div
                  id={`ai-source-snippet-${sourceKey}`}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <div className="mt-2 p-3.5 rounded-[14px] bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/50 text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                    {snippetText ? (
                      <span className="italic">&ldquo;{snippetText}&rdquo;</span>
                    ) : (
                      <span>{t('dashboard.noSourceSnippet')}</span>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
});

const AIGenerator = React.memo(function AIGenerator({
  onSave,
  isLoading: globalLoading,
  initialText,
}: AIGeneratorProps) {
  const { t, language } = useLanguage();
  const appliedInitialTextRef = useRef<string>('');
  const [sourceText, setSourceText] = useState(() =>
    typeof initialText === 'string' && initialText.trim().length > 0
      ? initialText.slice(0, MAX_CHARS)
      : ''
  );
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
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'oson' | 'orta' | 'qiyin'>('all');
  const [selectedLanguage, setSelectedLanguage] = useState<'Uzbek' | 'English' | 'Russian'>(() =>
    language === 'en' ? 'English' : 'Uzbek'
  );

  // Sync default AI output language with active UI language
  useEffect(() => {
    setSelectedLanguage(language === 'en' ? 'English' : 'Uzbek');
  }, [language]);

  // Prefill sourceText when launched from a Telegram DM forwarded draft
  useEffect(() => {
    if (
      typeof initialText === 'string' &&
      initialText.trim().length > 0 &&
      appliedInitialTextRef.current !== initialText
    ) {
      appliedInitialTextRef.current = initialText;
      setSourceText(initialText.slice(0, MAX_CHARS));
      setError(null);
      setGeneratedResult(null);
    }
  }, [initialText]);

  const trimmedLength = sourceText.trim().length;
  const remainingChars = Math.max(0, MIN_CHARS - trimmedLength);

  const isOverMaxChars = trimmedLength > MAX_CHARS;

  const handleGenerate = async (useCached = false) => {
    if (!useCached && trimmedLength < MIN_CHARS) {
      setError(t('ai.minCharsError'));
      return;
    }
    if (!useCached && isOverMaxChars) {
      setError(
        language === 'en'
          ? `Source text is too long (maximum ${MAX_CHARS} characters).`
          : `Matn juda uzun (maksimal ${MAX_CHARS} ta belgi ruxsat etiladi).`
      );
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
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const tgInitData = getTelegramInitData();
      if (tgInitData) {
        headers['x-telegram-init-data'] = tgInitData;
      }

      const fetchQuestionBatch = async (count: number) => {
        const response = await fetch('/api/generate-questions', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            text: sourceText,
            numQuestions: count,
            difficulty: selectedDifficulty,
            language: selectedLanguage,
          }),
        });

        const resText = await response.text();
        const upperResText = resText.toUpperCase();
        const isGatewayTimeout =
          response.status === 504 ||
          upperResText.includes('FUNCTION_INVOCATION_TIMEOUT') ||
          upperResText.includes('GATEWAY TIMEOUT');

        if (!response.ok) {
          let errorData: any;
          try {
            errorData = JSON.parse(resText);
          } catch {
            if (isGatewayTimeout) {
              throw new Error(t('ai.timeout504'));
            }
            throw new Error(
              t('ai.serverErrorStatus', {
                status: response.status,
                detail: resText.substring(0, 100) || t('ai.emptyServerMsg'),
              })
            );
          }

          if (isGatewayTimeout && !errorData?.error) {
            throw new Error(t('ai.timeout504'));
          }

          const internalError = errorData.error || '';
          const errCode = typeof errorData.code === 'string' && errorData.code.trim() ? errorData.code.trim() : '';
          const isKeyFailure =
            response.status === 401 ||
            response.status === 403 ||
            errCode === 'MISSING_API_KEY' ||
            errCode === 'API_KEY_INVALID' ||
            errCode === 'PERMISSION_DENIED' ||
            internalError.toLowerCase().includes('api key') ||
            internalError.toLowerCase().includes('kalit');
          if (isKeyFailure && !internalError) {
            throw new Error(t('ai.apiKeyError'));
          }

          const baseMsg = internalError || t('ai.requestFailed', { status: response.status });
          const withCode =
            errCode && !baseMsg.includes(errCode) && errCode !== `HTTP_${response.status}`
              ? `${baseMsg} [${errCode}]`
              : baseMsg;
          throw new Error(withCode);
        }

        let data: any;
        try {
          data = JSON.parse(resText);
        } catch {
          throw new Error(isGatewayTimeout ? t('ai.timeout504') : t('ai.invalidJson'));
        }

        return data;
      };

      let mergedRawQuestions: any[] = [];
      let singleBatchSummary: any = null;

      if (questionCount > 8) {
        const firstBatchCount = Math.ceil(questionCount / 2);
        const secondBatchCount = questionCount - firstBatchCount;
        const batchResults = await Promise.all([
          fetchQuestionBatch(firstBatchCount),
          fetchQuestionBatch(secondBatchCount),
        ]);

        const seenStems = new Set<string>();
        for (const batch of batchResults) {
          const list = Array.isArray(batch?.questions) ? batch.questions : [];
          for (const q of list) {
            const stemKey = typeof q?.text === 'string' ? q.text.trim().toLowerCase() : '';
            if (stemKey && !seenStems.has(stemKey)) {
              seenStems.add(stemKey);
              mergedRawQuestions.push(q);
            }
          }
        }
      } else {
        const singleResult = await fetchQuestionBatch(questionCount);
        mergedRawQuestions = Array.isArray(singleResult?.questions) ? singleResult.questions : [];
        singleBatchSummary = singleResult?.summary || null;
      }

      const enrichedQuestions = mergedRawQuestions.map((q: any) => {
        const cleanSnippet =
          typeof q?.sourceSnippet === 'string' && q.sourceSnippet.trim()
            ? q.sourceSnippet.trim()
            : typeof q?.sourceReference === 'string' && q.sourceReference.trim()
              ? q.sourceReference.trim()
              : undefined;
        const cleanReference =
          typeof q?.sourceReference === 'string' && q.sourceReference.trim()
            ? q.sourceReference.trim()
            : undefined;
        return {
          ...q,
          id: Math.random().toString(36).substring(2, 11),
          origin: 'ai-generated',
          sourceText: sourceText.substring(0, 500),
          ...(cleanSnippet ? { sourceSnippet: cleanSnippet } : {}),
          ...(cleanReference ? { sourceReference: cleanReference } : {}),
          createdAt: new Date().toISOString(),
          timesUsed: 0,
          timesCorrect: 0,
          timesIncorrect: 0,
          aiReviewed: false,
        };
      });

      const summary = singleBatchSummary || {
        total: enrichedQuestions.length,
        difficultyCounts: {
          oson: enrichedQuestions.filter((q: any) => q.difficulty === 'oson').length,
          orta: enrichedQuestions.filter((q: any) => q.difficulty === 'orta').length,
          qiyin: enrichedQuestions.filter((q: any) => q.difficulty === 'qiyin').length,
        },
      };

      const finalResult = { questions: enrichedQuestions, summary };
      setGeneratedResult(finalResult);
      setSelectedIndexes(new Set(enrichedQuestions.map((_: any, i: number) => i)));
      setExpandedSources(new Set());

      const hash = getHash(`${selectedLanguage}:${sourceText}`);
      const cacheKey = `ai_cache_${hash}`;
      const serializedCache = JSON.stringify({
        data: finalResult,
        timestamp: Date.now(),
      });
      try {
        localStorage.setItem(cacheKey, serializedCache);
      } catch (storageErr) {
        console.warn('AI cache write failed, evicting old AI cache entries:', storageErr);
        try {
          Object.keys(localStorage)
            .filter((k) => k.startsWith('ai_cache_'))
            .forEach((k) => localStorage.removeItem(k));
          localStorage.setItem(cacheKey, serializedCache);
        } catch {}
      }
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
    if (sourceText.length <= 100 || generatedResult) {
      return;
    }
    const timer = window.setTimeout(() => {
      const hash = getHash(`${selectedLanguage}:${sourceText}`);
      const cached = localStorage.getItem(`ai_cache_${hash}`);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          const age = Date.now() - parsed.timestamp;
          setCachedResult(age < 7 * 24 * 60 * 60 * 1000 ? parsed : null);
        } catch {
          setCachedResult(null);
        }
      } else {
        setCachedResult(null);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [sourceText, selectedLanguage, generatedResult]);

  const toggleSelection = useCallback((idx: number) => {
    setSelectedIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }, []);

  const toggleSource = useCallback((key: string) => {
    setExpandedSources((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const removeQuestion = useCallback((idx: number) => {
    setGeneratedResult((prev) =>
      prev ? { ...prev, questions: prev.questions.filter((_, i) => i !== idx) } : null
    );
    setSelectedIndexes((prev) => {
      const next = new Set(prev);
      next.delete(idx);
      return next;
    });
  }, []);

  const updateQuestion = useCallback((idx: number, updates: Partial<ExamQuestion>) => {
    setGeneratedResult((prev) => {
      if (!prev) return null;
      const nextQuestions = [...prev.questions];
      nextQuestions[idx] = { ...nextQuestions[idx], ...updates };
      return { ...prev, questions: nextQuestions };
    });
  }, []);

  const filteredQuestions = useMemo(() => {
    if (!generatedResult?.questions) return [];
    return generatedResult.questions
      .map((q, originalIdx) => ({ q, originalIdx }))
      .filter(({ q }) => difficultyFilter === 'all' || q.difficulty === difficultyFilter);
  }, [generatedResult, difficultyFilter]);

  const allSelectedCount = selectedIndexes.size;
  const totalGeneratedCount = generatedResult?.questions.length ?? 0;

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
                  <h2 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">
                    {t('ai.title')}
                  </h2>
                  <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    {t('ai.subtitle')}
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
                      aria-label={t('ai.sourceLabel')}
                      aria-describedby="ai-source-hint"
                      placeholder={t('ai.sourcePlaceholder')}
                      className="w-full h-72 sm:h-80 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[20px] p-5 text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/55 outline-none focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)] resize-none transition-colors"
                    />
                  </div>
                  <div
                    id="ai-source-hint"
                    className="flex flex-wrap items-center justify-between gap-2 px-2 text-xs font-semibold"
                  >
                    <span
                      className={
                        isOverMaxChars
                          ? 'text-[var(--md-sys-color-error)]'
                          : sourceText.length > 0 && remainingChars > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : remainingChars === 0
                              ? 'text-[var(--md-sys-color-success)]'
                              : 'text-[var(--md-sys-color-on-surface-variant)]'
                      }
                    >
                      {isOverMaxChars
                        ? language === 'en'
                          ? `Maximum ${MAX_CHARS.toLocaleString()} characters allowed`
                          : `Maksimal ${MAX_CHARS.toLocaleString()} ta belgi ruxsat etiladi`
                        : remainingChars > 0
                          ? t('ai.minCharsHint', { min: MIN_CHARS, remaining: remainingChars })
                          : t('ai.minCharsReady')}
                    </span>
                    <span
                      className={`tabular-nums ${
                        isOverMaxChars
                          ? 'text-[var(--md-sys-color-error)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)]'
                      }`}
                    >
                      {trimmedLength.toLocaleString()} / {MAX_CHARS.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-5 p-5 bg-[var(--md-sys-color-surface-container)] rounded-[20px] border border-[var(--md-sys-color-outline-variant)]/40">
                  <div className="flex-1 min-w-[200px]">
                    <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2">
                      {t('ai.questionCount')}
                    </label>
                    <div className="flex items-center gap-3">
                      <M3Slider
                        min={5}
                        max={30}
                        value={questionCount}
                        onChange={setQuestionCount}
                        ariaLabel={t('ai.questionCount')}
                      />
                      <span className="text-sm font-bold text-[var(--md-sys-color-primary)] w-8 text-right tabular-nums">
                        {questionCount}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 w-full sm:w-auto min-w-0">
                    <div className="min-w-0">
                      <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-1.5">
                        {t('ai.difficulty')}
                      </label>
                      <select
                        aria-label={t('ai.difficultyAria')}
                        value={selectedDifficulty}
                        onChange={(e) => setSelectedDifficulty(e.target.value)}
                        className="bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-[12px] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--md-sys-color-primary)]"
                      >
                        <option value="oson">{t('ai.diffEasy')}</option>
                        <option value="orta">{t('ai.diffMedium')}</option>
                        <option value="qiyin">{t('ai.diffHard')}</option>
                      </select>
                    </div>
                    <div className="min-w-0">
                      <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-1.5">
                        {t('ai.outputLanguage')}
                      </label>
                      <select
                        aria-label={t('ai.outputLanguageAria')}
                        value={selectedLanguage}
                        onChange={(e) => setSelectedLanguage(e.target.value as 'Uzbek' | 'English' | 'Russian')}
                        className="bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-[12px] px-3 py-2 text-xs font-semibold outline-none focus:border-[var(--md-sys-color-primary)]"
                      >
                        <option value="Uzbek">{t('language.uzName')}</option>
                        <option value="English">{t('language.enName')}</option>
                        <option value="Russian">Русский</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    {cachedResult && (
                      <M3Button
                        variant="outlined"
                        onClick={() => handleGenerate(true)}
                        icon={<RotateCcw className="w-4 h-4" />}
                      >
                        {t('ai.useCachedBtn')}
                      </M3Button>
                    )}
                    <M3Button
                      variant="filled"
                      onClick={() => handleGenerate()}
                      disabled={isGenerating || !sourceText.trim() || isOverMaxChars}
                      title={
                        remainingChars > 0
                          ? t('ai.minCharsHint', { min: MIN_CHARS, remaining: remainingChars })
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
                      {isGenerating ? t('ai.generatingBtn') : t('ai.generateBtn')}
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
            <div className="flex flex-col xl:flex-row gap-3.5 w-full min-w-0">
              <M3Card variant="elevated" className="p-5 flex-1 min-w-0 w-full">
                <div className="w-10 h-10 bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] rounded-[12px] flex items-center justify-center mb-3.5">
                  <Info className="w-5 h-5" />
                </div>
                <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1.5 break-words">
                  {t('ai.tip1Title')}
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                  {t('ai.tip1Desc')}
                </p>
              </M3Card>
              <M3Card variant="elevated" className="p-5 flex-1 min-w-0 w-full">
                <div className="w-10 h-10 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[12px] flex items-center justify-center mb-3.5">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1.5 break-words">
                  {t('ai.tip2Title')}
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                  {t('ai.tip2Desc')}
                </p>
              </M3Card>
              <M3Card variant="elevated" className="p-5 flex-1 min-w-0 w-full">
                <div className="w-10 h-10 bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-[12px] flex items-center justify-center mb-3.5">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface)] mb-1.5 break-words">
                  {t('ai.tip3Title')}
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                  {t('ai.tip3Desc')}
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
                  {generatedResult.saved ? t('ai.savedSuccess') : t('ai.resultHeader')}
                </h4>
                <p className="font-bold text-lg tabular-nums">
                  {generatedResult.saved
                    ? t('ai.savedSummaryDesc', { count: selectedIndexes.size })
                    : t('ai.generatedCountDesc', { count: generatedResult.summary.total })}
                </p>
              </div>
              {!generatedResult.saved && (
                <div className="flex gap-4 tabular-nums">
                  <div className="text-center px-4 border-r border-current/20">
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                      {t('ai.diffEasy')}
                    </p>
                    <p className="font-bold text-lg">{generatedResult.summary.difficultyCounts.oson}</p>
                  </div>
                  <div className="text-center px-4 border-r border-current/20">
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                      {t('ai.diffMedium')}
                    </p>
                    <p className="font-bold text-lg">{generatedResult.summary.difficultyCounts.orta}</p>
                  </div>
                  <div className="text-center px-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                      {t('ai.diffHard')}
                    </p>
                    <p className="font-bold text-lg">{generatedResult.summary.difficultyCounts.qiyin}</p>
                  </div>
                </div>
              )}
              <div className="flex gap-2">
                {generatedResult.saved ? (
                  <M3Button variant="elevated" size="sm" onClick={handleYanaSavollar}>
                    {t('ai.generateMore')}
                  </M3Button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGeneratedResult(null)}
                    className="px-4 py-2 bg-white/15 hover:bg-white/25 rounded-full text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('common.cancel')}
                  </button>
                )}
              </div>
            </div>

            {/* Difficulty Filter Bar */}
            {totalGeneratedCount > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'oson', 'orta', 'qiyin'] as const).map((lvl) => {
                  const isActive = difficultyFilter === lvl;
                  const label =
                    lvl === 'all'
                      ? `${t('common.selectAll').split(' ')[0]} (${totalGeneratedCount})`
                      : t(`difficulty.${lvl}` as TranslationKey);
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setDifficultyFilter(lvl)}
                      aria-pressed={isActive}
                      className={`px-3.5 py-2 rounded-[12px] text-xs font-semibold transition-colors cursor-pointer m3-focus-ring border ${
                        isActive
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40'
                          : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]/50 hover:bg-[var(--md-sys-color-surface-container)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Questions List */}
            <div className="space-y-4">
              {filteredQuestions.map(({ q, originalIdx }) => {
                const sourceKey = `${q.id || 'aiq'}-${originalIdx}`;
                return (
                  <GeneratedQuestionCard
                    key={sourceKey}
                    q={q}
                    idx={originalIdx}
                    sourceKey={sourceKey}
                    isSelected={selectedIndexes.has(originalIdx)}
                    isEditing={editingIndex === originalIdx}
                    isSourceOpen={expandedSources.has(sourceKey)}
                    onToggleSelection={toggleSelection}
                    onStartEdit={setEditingIndex}
                    onRemove={removeQuestion}
                    onUpdate={updateQuestion}
                    onToggleSource={toggleSource}
                  />
                );
              })}
            </div>

            {/* Bottom Frosted Glass Actions Overlay */}
            <div className="fixed tg-safe-fab-bottom md:bottom-5 left-0 md:left-[84px] right-0 px-4 sm:px-6 z-30 pointer-events-none">
              <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3 pointer-events-auto m3-glass-elevated p-2.5 rounded-[22px] shadow-[var(--md-sys-elevation-3)]">
                <M3Button
                  variant="outlined"
                  onClick={() => {
                    if (allSelectedCount === totalGeneratedCount) setSelectedIndexes(new Set());
                    else setSelectedIndexes(new Set(generatedResult.questions.map((_, i) => i)));
                  }}
                >
                  {allSelectedCount === totalGeneratedCount
                    ? t('common.deselectAll')
                    : t('common.selectAll')}
                </M3Button>

                <M3Button
                  variant="filled"
                  size="lg"
                  onClick={handleSaveSelected}
                  disabled={globalLoading || allSelectedCount === 0}
                  icon={globalLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                >
                  {t('ai.saveSelected', { count: allSelectedCount })}
                </M3Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export default AIGenerator;
