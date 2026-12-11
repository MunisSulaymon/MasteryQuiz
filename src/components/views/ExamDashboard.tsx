import React, { useState, useEffect, lazy, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Plus,
  ChevronDown,
  ChevronUp,
  Save,
  BarChart3,
  Search,
  Brain,
  Clock,
  Info,
  Cloud,
  History,
  TrendingUp,
  Target,
  ChevronRight,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Check,
  RefreshCw,
  Sparkles,
  X,
  Wind,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { QuizPack, ExamQuestion, ExamHistory } from '../../types';
import { useNavigation } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { TranslationKey } from '../../translations';
import { parseHemisText } from '../../utils/hemisParser';
import {
  extractTextFromFile,
  FileExtractionError,
  formatFileSize,
  isLikelyHemisFormat,
} from '../../utils/fileExtractor';
import { requestWebViewConfirm } from '../../utils/webViewDialogs';
import { dataService } from '../../services/dataService';
import { getTelegramInitData, getTelegramWebApp, hasTelegramInitData } from '../../services/telegramService';
import { useTelegramOptional } from '../../context/TelegramContext';
const AIGenerator = lazy(() => import('./AIGenerator'));
const ManualHemISEditorPage = lazy(() => import('./ManualHemISEditor/ManualHemISEditorPage'));
const HEMISTextGenerator = lazy(() => import('./HEMISTextGenerator'));
import FinancialShieldCard from './FinancialShieldCard';
const PackSelectionModal = lazy(() => import('../modals/PackSelectionModal'));
import M3LazyFallback from '../m3/M3LazyFallback';
import {
  M3Button,
  M3Card,
  M3Dialog,
  M3Snackbar,
  M3Tabs,
  M3TextField,
  M3TabOption,
} from '../m3/M3Primitives';

interface ExamDashboardProps {
  user: User | null;
  onLogin: () => void;
  onStart: (packId: string, config: any) => void;
  onRefreshPacks?: () => void;
  initialDraftText?: string;
}

type ExamTabId = 'questions' | 'exam' | 'history' | 'import' | 'ai' | 'hemis-matn' | 'manual';

const VALID_TABS: ExamTabId[] = ['questions', 'exam', 'history', 'import', 'ai', 'hemis-matn', 'manual'];

function getTabFromUrl(): ExamTabId {
  const params = new URLSearchParams(window.location.search);
  const param = params.get('tab') as ExamTabId | null;
  if (param && VALID_TABS.includes(param)) return param;
  const startParam =
    (window as any)?.Telegram?.WebApp?.initDataUnsafe?.start_param ||
    params.get('startapp') ||
    params.get('tgWebAppStartParam');
  if (
    typeof startParam === 'string' &&
    (startParam.trim().toLowerCase() === 'ai_generator' ||
      startParam.trim().startsWith('draft_'))
  ) {
    return 'ai';
  }
  return 'questions';
}

class TabErrorBoundary extends React.Component<
  { tabKey: string; errorTitle: string; retryLabel: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidUpdate(prevProps: { tabKey: string }) {
    if (prevProps.tabKey !== this.props.tabKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <M3Card variant="outlined" className="p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-[var(--md-sys-color-error)] mx-auto" />
          <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {this.props.errorTitle}
          </p>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">{this.state.message}</p>
          <M3Button variant="tonal" onClick={() => this.setState({ hasError: false, message: '' })}>
            {this.props.retryLabel}
          </M3Button>
        </M3Card>
      );
    }
    return this.props.children;
  }
}

const LIST_PAGE_SIZE = 25;

const PACK_COLOR_HEX: Record<string, string> = {
  indigo: '#4f46e5',
  emerald: '#10b981',
  blue: '#3b82f6',
  violet: '#8b5cf6',
  rose: '#f43f5e',
};

interface LoadMoreFooterProps {
  shownCount: number;
  totalCount: number;
  onLoadMore: () => void;
}

const LoadMoreFooter = React.memo(function LoadMoreFooter({
  shownCount,
  totalCount,
  onLoadMore,
}: LoadMoreFooterProps) {
  const { t } = useLanguage();
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore();
        }
      },
      { rootMargin: '280px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onLoadMore, shownCount, totalCount]);

  if (shownCount >= totalCount) return null;

  return (
    <div ref={sentinelRef} className="pt-2 pb-4 flex flex-col items-center gap-2">
      <M3Button variant="tonal" size="sm" onClick={onLoadMore}>
        {t('common.loadMore', { shown: shownCount, total: totalCount })}
      </M3Button>
    </div>
  );
});

interface QuestionBankCardProps {
  q: ExamQuestion;
  sourceKey: string;
  isSourceExpanded: boolean;
  onToggleSource: (qId: string) => void;
  onReview: (q: ExamQuestion) => void;
  onDelete: (qId: string) => void;
}

const QuestionBankCard = React.memo(function QuestionBankCard({
  q,
  sourceKey,
  isSourceExpanded,
  onToggleSource,
  onReview,
  onDelete,
}: QuestionBankCardProps) {
  const { t, language } = useLanguage();
  const snippet = (q.sourceSnippet || q.sourceReference || '').trim();
  const locale = language === 'en' ? 'en-US' : 'uz-UZ';
  const diffLabel =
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
    <div className="m3-list-item-opt rounded-[24px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]/55 p-5 sm:p-6 shadow-[var(--md-sys-elevation-1)] hover:border-[var(--md-sys-color-primary)]/40 transition-colors group">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide ${
                q.difficulty === 'oson'
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : q.difficulty === 'orta'
                    ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                    : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
              }`}
            >
              {diffLabel}
            </span>
            {q.origin === 'ai-generated' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] text-[11px] font-semibold">
                <Brain className="w-3 h-3" />
                {t('dashboard.aiGenerated')}
              </span>
            )}
            {q.aiReviewed && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3" />
                {t('dashboard.reviewed')}
              </span>
            )}
          </div>
          <h3 className="font-semibold text-[var(--md-sys-color-on-surface)] leading-relaxed text-base sm:text-lg">
            {q.text}
          </h3>
        </div>

        <div className="flex items-center gap-1 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={() => onDelete(q.id!)}
            aria-label={t('dashboard.deleteQuestionAria')}
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/50 transition-colors cursor-pointer m3-focus-ring"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-2.5 w-full min-w-0">
        {q.options.map((opt, i) => {
          const isCorrect = i === q.correctIndex;
          return (
            <div
              key={i}
              className={`p-3.5 rounded-[16px] text-xs sm:text-sm flex items-center gap-3 border min-w-0 ${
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
              <span className="break-words">{opt}</span>
            </div>
          );
        })}
      </div>

      {(q.origin === 'ai-generated' || Boolean(snippet)) && (
        <div className="mt-4 bg-[var(--md-sys-color-surface-container-low)] rounded-[18px] p-4 space-y-3 border border-[var(--md-sys-color-outline-variant)]/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {q.origin === 'ai-generated' ? (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <div className="w-14 h-1.5 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        q.confidenceScore && q.confidenceScore > 80
                          ? 'bg-[var(--md-sys-color-success)]'
                          : 'bg-[var(--md-sys-color-warning)]'
                      }`}
                      style={{ width: `${q.confidenceScore || 85}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    {t('dashboard.confidence', { score: q.confidenceScore || 85 })}
                  </span>
                </div>
                {q.bloomsLevel && (
                  <span className="text-[11px] font-semibold uppercase text-[var(--md-sys-color-on-surface-variant)]">
                    {bloomLabel}
                  </span>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                <Info className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                {t('dashboard.sourceSnippet')}
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSource(sourceKey);
                }}
                aria-expanded={isSourceExpanded}
                aria-controls={`bank-source-snippet-${sourceKey}`}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/50 px-2.5 py-1 rounded-full transition-colors cursor-pointer m3-focus-ring shrink-0"
              >
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>{isSourceExpanded ? t('dashboard.hideSource') : t('dashboard.sourceSnippet')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    isSourceExpanded ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {q.origin === 'ai-generated' && !q.aiReviewed && (
                <M3Button
                  variant="filled"
                  size="sm"
                  onClick={() => onReview(q)}
                  icon={<Check className="w-3.5 h-3.5" />}
                >
                  {t('dashboard.approveBtn')}
                </M3Button>
              )}
            </div>
          </div>

          <AnimatePresence initial={false}>
            {isSourceExpanded && (
              <motion.div
                id={`bank-source-snippet-${sourceKey}`}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="overflow-hidden"
              >
                <div className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 break-words">
                  {snippet ? (
                    <span className="italic">&ldquo;{snippet}&rdquo;</span>
                  ) : (
                    <span>{t('dashboard.noSourceSnippet')}</span>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <div className="mt-4 pt-3.5 border-t border-[var(--md-sys-color-outline-variant)]/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <BarChart3 className="w-3.5 h-3.5" />
            {t('dashboard.resultRate', {
              pct: q.timesUsed ? Math.round((q.timesCorrect / q.timesUsed) * 100) : 0,
            })}
          </span>
          {q.topic && <span>#{q.topic}</span>}
        </div>
        <div className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]/80 flex items-center gap-1 tabular-nums">
          <Clock className="w-3 h-3" />
          {new Date(q.createdAt).toLocaleDateString(locale)}
        </div>
      </div>
    </div>
  );
});

interface HistoryItemCardProps {
  h: ExamHistory;
  packName: string;
  onRetry: (h: ExamHistory) => void;
  onOpenDetails: (h: ExamHistory) => void;
}

const HistoryItemCard = React.memo(function HistoryItemCard({
  h,
  packName,
  onRetry,
  onOpenDetails,
}: HistoryItemCardProps) {
  const { t, language } = useLanguage();
  const locale = language === 'en' ? 'en-US' : 'uz-UZ';
  const typeLabel =
    h.examType === 'custom'
      ? t('exam.type.custom')
      : t('exam.typeControl', {
          type:
            h.examType === 'joriy' || h.examType === 'oraliq' || h.examType === 'yakuniy'
              ? t(`exam.type.${h.examType}` as TranslationKey)
              : h.examType,
        });

  return (
    <div className="m3-list-item-opt rounded-[22px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]/55 p-5 shadow-[var(--md-sys-elevation-1)] hover:border-[var(--md-sys-color-primary)]/40 transition-colors flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4 min-w-0">
        <div
          className={`w-14 h-14 rounded-[16px] flex flex-col items-center justify-center font-bold shrink-0 tabular-nums ${
            h.score >= 70
              ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
              : h.score >= 55
                ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]'
                : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
          }`}
        >
          <span className="text-lg leading-none">{h.ects}</span>
          <span className="text-[10px] mt-0.5">{h.score}%</span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-[var(--md-sys-color-secondary)]">
              {typeLabel}
            </span>
            <span className="text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              {new Date(h.createdAt).toLocaleDateString(locale)} ·{' '}
              {new Date(h.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          <h4 className="font-semibold text-[var(--md-sys-color-on-surface)] truncate">{packName}</h4>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] flex items-center gap-1.5 mt-0.5 tabular-nums">
            <Clock className="w-3.5 h-3.5" />
            {t('dashboard.timeUsedFmt', {
              min: Math.floor(h.timeUsed / 60),
              sec: (h.timeUsed % 60).toString().padStart(2, '0'),
            })}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onRetry(h)}
          className="w-10 h-10 bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] rounded-full flex items-center justify-center hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)] transition-colors group cursor-pointer m3-focus-ring"
          title={t('common.retry')}
          aria-label={t('common.retry')}
        >
          <RotateCcw className="w-4 h-4 group-hover:rotate-180 transition-transform" />
        </button>
        <M3Button
          variant="tonal"
          size="sm"
          onClick={() => onOpenDetails(h)}
          icon={<ChevronRight className="w-4 h-4" />}
        >
          {t('dashboard.details')}
        </M3Button>
      </div>
    </div>
  );
});

export default function ExamDashboard({
  user,
  onLogin,
  onStart,
  onRefreshPacks,
  initialDraftText,
}: ExamDashboardProps) {
  const { state: navState, push } = useNavigation();
  const { t, language } = useLanguage();
  const tgCtx = useTelegramOptional();
  const isTelegramWebView = Boolean(tgCtx?.hasInitData || hasTelegramInitData());
  const [tgGuestDismissed, setTgGuestDismissed] = useState(false);
  const [activeTab, setActiveTabState] = useState<ExamTabId>(() => getTabFromUrl());
  const [visitedTabs, setVisitedTabs] = useState<Set<ExamTabId>>(() => new Set([getTabFromUrl()]));
  const [packs, setPacks] = useState<QuizPack[]>([]);
  const [selectedPackId, setSelectedPackId] = useState<string>('');
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [questionSearch, setQuestionSearch] = useState('');
  const [history, setHistory] = useState<ExamHistory[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isPacksLoading, setIsPacksLoading] = useState(true);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expandedSources, setExpandedSources] = useState<Set<string>>(new Set());
  const [visibleQuestionsCount, setVisibleQuestionsCount] = useState(LIST_PAGE_SIZE);
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(LIST_PAGE_SIZE);
  const [visibleImportCount, setVisibleImportCount] = useState(LIST_PAGE_SIZE);
  const loadedQuestionsPackRef = React.useRef<string | null>(null);
  const loadedHistoryRef = React.useRef(false);
  const selectedPackIdRef = React.useRef(selectedPackId);
  selectedPackIdRef.current = selectedPackId;

  const setActiveTab = React.useCallback((nextTab: ExamTabId) => {
    setActiveTabState(nextTab);
    setVisitedTabs((prev) => {
      if (prev.has(nextTab)) return prev;
      const next = new Set(prev);
      next.add(nextTab);
      return next;
    });
    const params = new URLSearchParams(window.location.search);
    params.set('tab', nextTab);
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}?${params.toString()}${window.location.hash}`
    );
  }, []);

  const navDraftText = navState.stack[navState.stack.length - 1]?.params?.draftText;
  const resolvedDraftText =
    typeof navDraftText === 'string' && navDraftText.trim().length > 0
      ? navDraftText
      : initialDraftText;

  useEffect(() => {
    const initialTab = navState.stack[navState.stack.length - 1]?.params?.initialTab as ExamTabId | undefined;
    if (initialTab && VALID_TABS.includes(initialTab) && initialTab !== activeTab) {
      setActiveTab(initialTab);
      return;
    }
    if (resolvedDraftText && resolvedDraftText.trim().length > 0 && activeTab !== 'ai') {
      setActiveTab('ai');
    }
  }, [navState.stack, activeTab, setActiveTab, resolvedDraftText]);

  useEffect(() => {
    const onPopState = () => {
      const urlTab = getTabFromUrl();
      setActiveTabState(urlTab);
      setVisitedTabs((prev) => {
        if (prev.has(urlTab)) return prev;
        const next = new Set(prev);
        next.add(urlTab);
        return next;
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Exam Config States
  const [examType, setExamType] = useState<'joriy' | 'oraliq' | 'yakuniy' | 'custom'>('yakuniy');
  const [questionCount, setQuestionCount] = useState(30);
  const [timeLimit, setTimeLimit] = useState(60);
  const [difficulties, setDifficulties] = useState({ oson: 15, orta: 55, qiyin: 30 });
  const [showAdvanced, setShowAdvanced] = useState(false);

  const EXAM_PRESETS = {
    joriy: { questions: 15, time: 20, diff: { oson: 35, orta: 55, qiyin: 10 } },
    oraliq: { questions: 25, time: 40, diff: { oson: 20, orta: 60, qiyin: 20 } },
    yakuniy: { questions: 30, time: 60, diff: { oson: 15, orta: 55, qiyin: 30 } },
    custom: { questions: 30, time: 60, diff: { oson: 15, orta: 55, qiyin: 30 } },
  };

  useEffect(() => {
    if (examType !== 'custom') {
      const preset = EXAM_PRESETS[examType];
      setQuestionCount(preset.questions);
      setTimeLimit(preset.time);
      setDifficulties(preset.diff);
    }
  }, [examType]);

  const handleStartExam = () => {
    if (selectedPackId && dataService.getSettings().sessiyaSurvivalMode) {
      void dataService.prefetchSessiyaQuestions(selectedPackId, {
        candidateQuestions: questions,
        limit: 50,
      });
    }
    const params = {
      packId: selectedPackId,
      type: examType,
      count: questionCount,
      time: timeLimit,
      oson: difficulties.oson,
      orta: difficulties.orta,
      qiyin: difficulties.qiyin,
    };
    onStart(selectedPackId, params);
  };

  // Import states
  const [rawText, setRawText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<any>(null);
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [showInstructions, setShowInstructions] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress] = useState(0);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [isAiFormatting, setIsAiFormatting] = useState(false);
  const [processingFileName, setProcessingFileName] = useState<string | null>(null);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{
    name: string;
    sizeLabel: string;
    fromFile: boolean;
  } | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const toastTimerRef = React.useRef<number | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);

  const showToast = React.useCallback(
    (message: string, type: 'success' | 'error' | 'warning', durationMs = 3500) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ message, type });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // New Pack Modal
  const [showNewPackModal, setShowNewPackModal] = useState(false);
  const [showPackSelectionModal, setShowPackSelectionModal] = useState(false);
  const [pendingQuestions, setPendingQuestions] = useState<ExamQuestion[]>([]);
  const [newPackName, setNewPackName] = useState('');
  const [newPackColor, setNewPackColor] = useState('emerald');

  const COLORS = ['indigo', 'emerald', 'blue', 'violet', 'rose'];

  const TABS: M3TabOption<ExamTabId>[] = [
    { id: 'questions', label: t('dashboard.tabQuestions') },
    { id: 'exam', label: t('dashboard.tabExam') },
    { id: 'history', label: t('dashboard.tabHistory') },
    { id: 'import', label: t('dashboard.tabImport') },
    { id: 'ai', label: t('dashboard.tabAi') },
    { id: 'hemis-matn', label: t('dashboard.tabHemisText') },
    { id: 'manual', label: t('dashboard.tabManual') },
  ];

  useEffect(() => {
    loadedQuestionsPackRef.current = null;
    loadedHistoryRef.current = false;
    fetchPacks();
  }, [user]);

  useEffect(() => {
    if (activeTab === 'questions') {
      if (isPacksLoading) return;
      if (!selectedPackId) {
        setQuestions([]);
        setIsLoading(false);
        loadedQuestionsPackRef.current = null;
        return;
      }
      if (loadedQuestionsPackRef.current !== selectedPackId) {
        fetchQuestions(selectedPackId);
      }
    }
    if (activeTab === 'history' && !loadedHistoryRef.current) {
      fetchHistory();
    }
  }, [selectedPackId, activeTab, isPacksLoading]);

  const fetchPacks = async () => {
    setIsPacksLoading(true);
    setLoadError(null);
    try {
      const fetchedPacks = await dataService.getPacks();
      const safePacks = Array.isArray(fetchedPacks) ? fetchedPacks : [];
      setPacks(safePacks);
      if (safePacks.length > 0) {
        const stillExists = safePacks.some((p) => p.id === selectedPackId);
        if (!selectedPackId || !stillExists) {
          setSelectedPackId(safePacks[0].id);
        }
      } else {
        setSelectedPackId('');
        setQuestions([]);
        setIsLoading(false);
        loadedQuestionsPackRef.current = null;
      }
    } catch (err: any) {
      console.error('Failed to fetch packs:', err);
      setLoadError(err?.message || t('dashboard.loadPacksError'));
      setIsLoading(false);
    } finally {
      setIsPacksLoading(false);
    }
  };

  const fetchQuestions = React.useCallback(async (packId = selectedPackIdRef.current, force = false) => {
    if (!packId) {
      setQuestions([]);
      setIsLoading(false);
      loadedQuestionsPackRef.current = null;
      return;
    }
    if (!force && loadedQuestionsPackRef.current === packId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const qs = await dataService.getQuestions(packId);
      setQuestions(Array.isArray(qs) ? qs : []);
      loadedQuestionsPackRef.current = packId;
    } catch (err: any) {
      console.error('Failed to fetch questions:', err);
      setLoadError(err?.message || t('dashboard.loadQuestionsError'));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  const fetchHistory = async (force = false) => {
    if (!force && loadedHistoryRef.current) return;
    setIsHistoryLoading(true);
    try {
      const data = await dataService.getExamHistory();
      setHistory(Array.isArray(data) ? data : []);
      loadedHistoryRef.current = true;
    } catch (err) {
      console.error(err);
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const isRawTextHemis = React.useMemo(() => isLikelyHemisFormat(rawText), [rawText]);
  const showAiFormatAction = rawText.trim().length >= 15 && !isRawTextHemis;

  const processUploadedFile = async (file: File) => {
    setIsExtractingFile(true);
    setProcessingFileName(file.name);
    setFileWarning(null);
    setParseResult(null);

    try {
      const { text } = await extractTextFromFile(file);
      setRawText(text);
      setUploadedFileMeta({
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        fromFile: true,
      });

      if (isLikelyHemisFormat(text)) {
        showToast(t('dashboard.fileExtractedHemis', { name: file.name }), 'success', 4000);
      } else {
        showToast(t('dashboard.fileExtractedRaw', { name: file.name }), 'success', 4500);
      }
    } catch (err) {
      if (err instanceof FileExtractionError) {
        if (err.code === 'FILE_TOO_LARGE') {
          showToast(t('dashboard.fileTooLargeError'), 'error', 4500);
        } else if (err.code === 'UNSUPPORTED_TYPE') {
          showToast(t('dashboard.fileUnsupportedError'), 'error', 4500);
        } else if (err.code === 'EMPTY_TEXT') {
          const warningMsg = t('dashboard.fileEmptyWarning');
          setFileWarning(warningMsg);
          setUploadedFileMeta({
            name: file.name,
            sizeLabel: formatFileSize(file.size),
            fromFile: true,
          });
          showToast(warningMsg, 'warning', 5000);
        } else {
          showToast(t('dashboard.fileReadError'), 'error', 4500);
        }
      } else {
        showToast(t('dashboard.fileReadError'), 'error', 4500);
      }
    } finally {
      setIsExtractingFile(false);
      setProcessingFileName(null);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processUploadedFile(file);
  };

  const handleDropZoneDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingFile) {
      setIsDraggingFile(true);
    }
  };

  const handleDropZoneDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDraggingFile(false);
    }
  };

  const handleDropZoneDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (isExtractingFile || isAiFormatting) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processUploadedFile(file);
    }
  };

  const handleAiFormatHemis = async () => {
    const trimmed = rawText.trim();
    if (trimmed.length < 15 || isAiFormatting) return;
    if (rawText.length > 25000 || trimmed.length > 25000) {
      showToast(t('dashboard.aiFormatTooLong'), 'warning', 5000);
      return;
    }

    const splitChunks = (input: string, maxChunkSize = 14000): string[] => {
      if (input.length <= maxChunkSize) return [input];
      const chunks: string[] = [];
      let cursor = 0;
      while (cursor < input.length) {
        let end = Math.min(cursor + maxChunkSize, input.length);
        if (end < input.length) {
          const dblNewline = input.lastIndexOf('\n\n', end);
          if (dblNewline > cursor + maxChunkSize * 0.5) {
            end = dblNewline;
          } else {
            const newline = input.lastIndexOf('\n', end);
            if (newline > cursor + maxChunkSize * 0.5) {
              end = newline;
            }
          }
        }
        const chunk = input.slice(cursor, end).trim();
        if (chunk) chunks.push(chunk);
        cursor = end;
      }
      return chunks;
    };

    setIsAiFormatting(true);
    setFileWarning(null);

    try {
      const chunks = splitChunks(trimmed, 14000);
      const initData = getTelegramInitData() || '';
      const formattedParts: string[] = [];

      for (const chunk of chunks) {
        const response = await fetch('/api/generate-questions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(initData ? { 'X-Telegram-Init-Data': initData } : {}),
          },
          body: JSON.stringify({
            mode: 'format-hemis',
            text: chunk,
            language,
          }),
        });

        if (!response.ok) {
          const resText = await response.text();
          let errMessage = t('dashboard.aiFormatError');
          try {
            const parsedErr = JSON.parse(resText);
            if (parsedErr?.error) errMessage = parsedErr.error;
          } catch {
            // keep localized fallback
          }
          throw new Error(errMessage);
        }

        const data = await response.json();
        if (typeof data?.formattedText === 'string' && data.formattedText.trim()) {
          formattedParts.push(data.formattedText.trim());
        }
      }

      if (formattedParts.length === 0) {
        throw new Error(t('dashboard.aiFormatError'));
      }

      setRawText(formattedParts.join('\n\n'));
      setParseResult(null);
      showToast(t('dashboard.aiFormatSuccess'), 'success', 4500);
    } catch (err: any) {
      console.error('AI HEMIS formatting failed:', err);
      showToast(err?.message || t('dashboard.aiFormatError'), 'error', 4500);
    } finally {
      setIsAiFormatting(false);
    }
  };

  const handleParse = async () => {
    if (!rawText.trim()) return;
    setIsParsing(true);
    await new Promise((r) => setTimeout(r, 400));
    const result = parseHemisText(rawText);
    setParseResult(result);
    setVisibleImportCount(LIST_PAGE_SIZE);
    setSelectedIndexes(new Set(result.questions.map((_: any, i: number) => i)));
    setIsParsing(false);
  };

  const handleCreatePack = async () => {
    if (!newPackName.trim()) return;
    const newId = Math.random().toString(36).substring(2, 11);
    const newPack: QuizPack = {
      id: newId,
      name: newPackName,
      color: newPackColor,
      questionCount: 0,
      setSize: 20,
      createdAt: Date.now(),
      lastStudied: Date.now(),
      deleteAt: null,
    } as QuizPack;

    await dataService.savePack(newPack);
    await fetchPacks();
    setSelectedPackId(newId);
    if (onRefreshPacks) onRefreshPacks();
    setShowNewPackModal(false);
    setNewPackName('');
  };

  const handleSaveImport = async () => {
    if (!parseResult) return;

    const questionsToSave: ExamQuestion[] = parseResult.questions
      .filter((_: any, idx: number) => selectedIndexes.has(idx))
      .map((q: any) => ({
        id: Math.random().toString(36).substring(2, 11),
        text: q.text || '',
        options: q.options || [],
        correctIndex: q.correctIndex,
        hemisRaw: q.hemisRaw,
        difficulty: q.difficulty || 'orta',
        topic: q.topic || null,
        source_platform: 'exam',
        createdAt: Date.now(),
        createdBy: user?.uid || 'guest',
        timesUsed: 0,
        timesCorrect: 0,
        timesIncorrect: 0,
        origin: q.origin || 'hemis-import',
        ...(typeof q.sourceSnippet === 'string' && q.sourceSnippet.trim()
          ? { sourceSnippet: q.sourceSnippet.trim() }
          : {}),
        ...(typeof q.sourceReference === 'string' && q.sourceReference.trim()
          ? { sourceReference: q.sourceReference.trim() }
          : {}),
      }));

    if (questionsToSave.length === 0) return;

    if (!selectedPackId) {
      setPendingQuestions(questionsToSave);
      setShowPackSelectionModal(true);
      return;
    }

    await performSave(selectedPackId, questionsToSave);
    setRawText('');
    setParseResult(null);
    setUploadedFileMeta(null);
    setFileWarning(null);
  };

  const performSave = React.useCallback(
    async (packId: string, questionsToSave: ExamQuestion[], providedName?: string) => {
      setIsSaving(true);
      try {
        await dataService.addQuestionsToPack(packId, questionsToSave);
        const packName = providedName || packs.find((p) => p.id === packId)?.name || t('dashboard.defaultPackName');
        setToast({
          message: t('dashboard.savedToPack', { count: questionsToSave.length, packName }),
          type: 'success',
        });
        setTimeout(() => setToast(null), 3000);

        await fetchPacks();
        loadedQuestionsPackRef.current = null;
        if (packId === selectedPackIdRef.current) {
          await fetchQuestions(packId, true);
        }
        if (onRefreshPacks) onRefreshPacks();
        setActiveTab('questions');
        setSelectedPackId(packId);
        setRawText('');
        setParseResult(null);
        setUploadedFileMeta(null);
        setFileWarning(null);
      } catch (err: any) {
        console.error(err);
        setToast({
          message: t('dashboard.saveError', { message: err.message || t('common.unknownError') }),
          type: 'error',
        });
        setTimeout(() => setToast(null), 3000);
      } finally {
        setIsSaving(false);
        setShowPackSelectionModal(false);
        setPendingQuestions([]);
      }
    },
    [packs, fetchQuestions, onRefreshPacks, setActiveTab, t]
  );

  const handleSaveAIGenerated = React.useCallback(
    async (questionsToSave: ExamQuestion[]) => {
      const currentPackId = selectedPackIdRef.current;
      if (!currentPackId) {
        setPendingQuestions(questionsToSave);
        setShowPackSelectionModal(true);
        return;
      }
      await performSave(currentPackId, questionsToSave);
    },
    [performSave]
  );

  const handleCreateAndSave = async (name: string, autoDeleteDays: number | null) => {
    setIsSaving(true);
    try {
      const newId = Math.random().toString(36).substring(2, 11);
      const newPack: QuizPack = {
        id: newId,
        name,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        questionCount: 0,
        setSize: 20,
        createdAt: Date.now(),
        lastStudied: Date.now(),
        deleteAt: autoDeleteDays ? Date.now() + autoDeleteDays * 24 * 60 * 60 * 1000 : null,
      } as QuizPack;

      await dataService.savePack(newPack);
      await performSave(newId, pendingQuestions, name);
    } catch (e: any) {
      console.error(e);
      setToast({ message: t('dashboard.packCreateError'), type: 'error' });
      setTimeout(() => setToast(null), 3000);
      setIsSaving(false);
    }
  };

  const handleReviewQuestion = React.useCallback(async (q: ExamQuestion) => {
    const packId = selectedPackIdRef.current;
    if (!q.id || !packId) return;
    try {
      const updated = { ...q, aiReviewed: true };
      await dataService.updateQuestion(packId, updated);
      setQuestions((prev) => prev.map((item) => (item.id === q.id ? { ...item, aiReviewed: true } : item)));
      setToast({ message: t('dashboard.questionApproved'), type: 'success' });
      setTimeout(() => setToast(null), 2000);
    } catch (e: any) {
      console.error(e);
      setToast({ message: t('common.errorPrefix', { message: e.message }), type: 'error' });
      setTimeout(() => setToast(null), 3000);
    }
  }, [t]);

  const handleDeleteQuestion = React.useCallback(async (qId: string) => {
    const packId = selectedPackIdRef.current;
    if (!packId) return;
    const confirmed = await requestWebViewConfirm({
      message: t('dashboard.deleteQuestionConfirm'),
      isDestructive: true,
    });
    if (!confirmed) return;
    try {
      await dataService.deleteQuestion(packId, qId);
      setQuestions((prev) => prev.filter((q) => q.id !== qId));
      await fetchPacks();
      setToast({ message: t('dashboard.questionDeleted'), type: 'success' });
      setTimeout(() => setToast(null), 2000);
    } catch (e: any) {
      console.error(e);
      setToast({ message: t('dashboard.questionDeleteError'), type: 'error' });
      setTimeout(() => setToast(null), 3000);
    }
  }, [t]);

  const toggleSource = React.useCallback((qId: string) => {
    setExpandedSources((prev) => {
      const next = new Set(prev);
      if (next.has(qId)) next.delete(qId);
      else next.add(qId);
      return next;
    });
  }, []);

  const handleRetryHistory = React.useCallback(
    (h: ExamHistory) => {
      if (!h.config) {
        setToast({ message: t('dashboard.noConfigFound'), type: 'error' });
        setTimeout(() => setToast(null), 3000);
        return;
      }
      const config = {
        packId: h.packId,
        type: h.examType,
        count: h.config.questionCount,
        time: h.config.timeLimit,
        oson: h.config.difficulties.oson,
        orta: h.config.difficulties.orta,
        qiyin: h.config.difficulties.qiyin,
      };
      onStart(h.packId, config);
    },
    [onStart, t]
  );

  const handleOpenHistoryDetails = React.useCallback(
    (h: ExamHistory) => {
      push('exam-results', h);
    },
    [push]
  );

  const handleManualRefresh = React.useCallback(() => {
    fetchQuestions(selectedPackIdRef.current, true);
  }, [fetchQuestions]);

  const toggleSelection = (idx: number) => {
    const next = new Set(selectedIndexes);
    if (next.has(idx)) next.delete(idx);
    else next.add(idx);
    setSelectedIndexes(next);
  };

  const updateQuestionData = (idx: number, updates: any) => {
    setParseResult((prev: any) => ({
      ...prev,
      questions: prev.questions.map((q: any, i: number) => (i === idx ? { ...q, ...updates } : q)),
    }));
  };

  const bestEcts = React.useMemo(
    () => (history.length > 0 ? [...history].sort((a, b) => b.score - a.score)[0].ects : '—'),
    [history]
  );

  const packNameById = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const p of packs) map.set(p.id, p.name);
    return map;
  }, [packs]);

  const filteredQuestions = React.useMemo(() => {
    const q = questionSearch.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter(
      (item) =>
        item.text.toLowerCase().includes(q) ||
        (item.topic && item.topic.toLowerCase().includes(q)) ||
        item.options.some((opt) => opt.toLowerCase().includes(q))
    );
  }, [questions, questionSearch]);

  useEffect(() => {
    setVisibleQuestionsCount(LIST_PAGE_SIZE);
  }, [selectedPackId, questionSearch]);

  const visibleQuestions = React.useMemo(
    () => filteredQuestions.slice(0, visibleQuestionsCount),
    [filteredQuestions, visibleQuestionsCount]
  );

  const visibleHistory = React.useMemo(
    () => history.slice(0, visibleHistoryCount),
    [history, visibleHistoryCount]
  );

  const visibleImportQuestions = React.useMemo(
    () => (parseResult?.questions ? parseResult.questions.slice(0, visibleImportCount) : []),
    [parseResult, visibleImportCount]
  );

  const loadMoreQuestions = React.useCallback(() => {
    setVisibleQuestionsCount((prev) => prev + LIST_PAGE_SIZE);
  }, []);

  const loadMoreHistory = React.useCallback(() => {
    setVisibleHistoryCount((prev) => prev + LIST_PAGE_SIZE);
  }, []);

  const loadMoreImport = React.useCallback(() => {
    setVisibleImportCount((prev) => prev + LIST_PAGE_SIZE);
  }, []);

  const importGuideParts = t('dashboard.importGuideIntro').split('{plus}');
  const afterPlus = (importGuideParts[1] || '').split('{eq}');
  const afterEq = (afterPlus[1] || '').split('{hash}');

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden pb-28">
      {/* Subheader Control Bar */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-4">
        <M3Card variant="elevated" className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-secondary)] block">
              {t('dashboard.bankHeader')}
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <h1 className="m3-title text-lg text-[var(--md-sys-color-on-surface)] truncate">
                {selectedPackId
                  ? packs.find((p) => p.id === selectedPackId)?.name || t('dashboard.defaultPackName')
                  : isPacksLoading
                    ? t('common.loading')
                    : t('dashboard.selectPack')}
              </h1>
              <button
                type="button"
                onClick={() => fetchPacks()}
                aria-label={t('dashboard.refreshPacksAria')}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] transition-colors cursor-pointer m3-focus-ring"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isPacksLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {!user && !isTelegramWebView && (
              <M3Button
                variant="tonal"
                size="sm"
                onClick={onLogin}
                icon={<Cloud className="w-4 h-4" />}
                className="hidden sm:inline-flex"
              >
                {t('sync.saveToCloud')}
              </M3Button>
            )}

            <select
              aria-label={t('dashboard.selectPackAria')}
              value={selectedPackId}
              onChange={(e) => setSelectedPackId(e.target.value)}
              className="max-w-[160px] sm:max-w-[220px] min-h-[40px] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full text-xs font-semibold px-4 py-2 outline-none focus:border-[var(--md-sys-color-primary)] cursor-pointer m3-focus-ring"
            >
              <option value="" disabled>
                {t('dashboard.selectOption')}
              </option>
              {packs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <M3Button
              variant="filled"
              size="sm"
              onClick={() => setShowNewPackModal(true)}
              icon={<Plus className="w-4 h-4" />}
              aria-label={t('dashboard.newPackAria')}
            >
              <span className="hidden sm:inline">{t('common.new')}</span>
            </M3Button>
          </div>
        </M3Card>
      </div>

      {!user && (
        isTelegramWebView ? (
          !tgGuestDismissed && (
            <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-4">
              <div className="rounded-[22px] p-4 sm:p-5 bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]/50 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-[14px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{t('auth.telegramNoGoogleTitle')}</p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {t('auth.telegramNoGoogleDesc')}
                    </p>
                  </div>
                </div>
                <M3Button variant="tonal" size="sm" onClick={() => setTgGuestDismissed(true)}>
                  {t('auth.continueGuestLocal')}
                </M3Button>
              </div>
            </div>
          )
        ) : (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-4">
            <div className="rounded-[22px] p-4 sm:p-5 bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border border-[var(--md-sys-color-outline-variant)]/40 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-[14px] bg-[var(--md-sys-color-secondary)] text-[var(--md-sys-color-on-secondary)] flex items-center justify-center shrink-0">
                  <Cloud className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t('dashboard.guestPrompt')}</p>
                  <p className="text-xs opacity-80">{t('dashboard.guestSubprompt')}</p>
                </div>
              </div>
              <M3Button variant="filled" size="sm" onClick={onLogin}>
                {t('common.signIn')}
              </M3Button>
            </div>
          </div>
        )
      )}

      {/* Tabs */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-5">
        <M3Tabs<ExamTabId>
          idPrefix="exam"
          ariaLabel={t('dashboard.tabsAria')}
          tabs={TABS}
          activeTab={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 mt-6">
        {visitedTabs.has('questions') && (
          <section
            role="tabpanel"
            id="exam-panel-questions"
            aria-labelledby="exam-tab-questions"
            hidden={activeTab !== 'questions'}
          >
            <TabErrorBoundary
              tabKey="questions"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <div className="space-y-4">
                {isPacksLoading || isLoading ? (
                  <div className="flex flex-col items-center justify-center py-24 gap-4">
                    <Loader2 className="w-8 h-8 text-[var(--md-sys-color-primary)] animate-spin" />
                    <p className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-on-surface-variant)]">
                      {t('common.loading')}
                    </p>
                  </div>
                ) : loadError ? (
                  <M3Card variant="outlined" className="py-12 px-6 flex flex-col items-center text-center gap-4">
                    <AlertTriangle className="w-8 h-8 text-[var(--md-sys-color-error)]" />
                    <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{loadError}</p>
                    <M3Button variant="filled" onClick={fetchPacks}>
                      {t('common.retry')}
                    </M3Button>
                  </M3Card>
                ) : questions.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between px-1 mb-2 gap-3">
                      <span className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                        {questionSearch.trim()
                          ? t('dashboard.searchFilteredCount', {
                              filtered: filteredQuestions.length,
                              total: questions.length,
                            })
                          : t('common.questionsCount', { count: questions.length })}
                      </span>
                      <div className="flex items-center gap-2 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/60 rounded-full px-3 py-1.5">
                        <Search className="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
                        <input
                          type="text"
                          value={questionSearch}
                          onChange={(e) => setQuestionSearch(e.target.value)}
                          aria-label={t('dashboard.searchInputAria')}
                          placeholder={t('common.searchPlaceholder')}
                          className="bg-transparent border-none text-xs font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 focus:outline-none p-0 w-24 sm:w-36"
                        />
                      </div>
                    </div>

                    {filteredQuestions.length === 0 ? (
                      <M3Card variant="outlined" className="py-10 px-6 flex flex-col items-center text-center gap-3">
                        <Search className="w-7 h-7 text-[var(--md-sys-color-on-surface-variant)]" />
                        <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                          {t('dashboard.searchEmpty', { query: questionSearch })}
                        </p>
                        <M3Button variant="tonal" size="sm" onClick={() => setQuestionSearch('')}>
                          {t('dashboard.clearSearch')}
                        </M3Button>
                      </M3Card>
                    ) : (
                      <>
                        {visibleQuestions.map((q, idx) => {
                          const qKey = q.id || `bank-${idx}`;
                          return (
                            <QuestionBankCard
                              key={qKey}
                              q={q}
                              sourceKey={qKey}
                              isSourceExpanded={expandedSources.has(qKey)}
                              onToggleSource={toggleSource}
                              onReview={handleReviewQuestion}
                              onDelete={handleDeleteQuestion}
                            />
                          );
                        })}
                        <LoadMoreFooter
                          shownCount={visibleQuestions.length}
                          totalCount={filteredQuestions.length}
                          onLoadMore={loadMoreQuestions}
                        />
                      </>
                    )}
                  </>
                ) : (
                  <M3Card variant="outlined" className="border-dashed py-16 px-8 flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-[var(--md-sys-color-surface-container)] rounded-[20px] flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] mb-5">
                      <FileText className="w-8 h-8" />
                    </div>
                    <h3 className="m3-title text-lg text-[var(--md-sys-color-on-surface)] mb-2">
                      {t('dashboard.emptyQuestionsTitle')}
                    </h3>
                    <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] max-w-xs mb-6">
                      {t('dashboard.emptyQuestionsDesc')}
                    </p>
                    <M3Button variant="filled" onClick={() => setActiveTab('import')} icon={<Upload className="w-4 h-4" />}>
                      {t('dashboard.goToImport')}
                    </M3Button>
                  </M3Card>
                )}
              </div>
            </TabErrorBoundary>
          </section>
        )}

        {visitedTabs.has('history') && (
          <section
            role="tabpanel"
            id="exam-panel-history"
            aria-labelledby="exam-tab-history"
            hidden={activeTab !== 'history'}
          >
            <TabErrorBoundary
              tabKey="history"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <div className="space-y-6">
                {isHistoryLoading ? (
                  <div className="flex flex-col items-center justify-center py-24 gap-4">
                    <Loader2 className="w-8 h-8 text-[var(--md-sys-color-primary)] animate-spin" />
                    <p className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-on-surface-variant)]">
                      {t('common.loading')}
                    </p>
                  </div>
                ) : history.length > 0 ? (
                  <>
                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 w-full min-w-0">
                      <M3Card variant="elevated" className="p-5 flex flex-col gap-1 min-w-0 break-words">
                        <History className="w-5 h-5 text-[var(--md-sys-color-on-surface-variant)] mb-1.5" />
                        <span className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                          {t('dashboard.historyTotal')}
                        </span>
                        <span className="text-xl font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                          {t('common.countUnit', { count: history.length })}
                        </span>
                      </M3Card>
                      <M3Card variant="elevated" className="p-5 flex flex-col gap-1 min-w-0 break-words">
                        <Target className="w-5 h-5 text-[var(--md-sys-color-secondary)] mb-1.5" />
                        <span className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                          {t('dashboard.historyAvg')}
                        </span>
                        <span className="text-xl font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                          {Math.round(history.reduce((acc, h) => acc + h.score, 0) / history.length)}%
                        </span>
                      </M3Card>
                      <M3Card variant="elevated" className="p-5 flex flex-col gap-1 min-w-0 break-words">
                        <CheckCircle2 className="w-5 h-5 text-[var(--md-sys-color-primary)] mb-1.5" />
                        <span className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                          {t('dashboard.historyBest')}
                        </span>
                        <span className="text-xl font-bold text-[var(--md-sys-color-on-surface)]">
                          {bestEcts}
                        </span>
                      </M3Card>
                      <M3Card variant="elevated" className="p-5 flex flex-col gap-1 min-w-0 break-words">
                        <TrendingUp className="w-5 h-5 text-[var(--md-sys-color-warning)] mb-1.5" />
                        <span className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                          {t('dashboard.historyTrend')}
                        </span>
                        <span className="text-xl font-bold text-[var(--md-sys-color-on-surface)]">
                          {history.length > 1
                            ? history[0].score >= history[history.length - 1].score
                              ? t('dashboard.trendUp')
                              : t('dashboard.trendDown')
                            : '—'}
                        </span>
                      </M3Card>
                    </div>

                    <div className="space-y-3">
                      <h3 className="m3-label text-xs uppercase tracking-widest text-[var(--md-sys-color-on-surface-variant)] px-1">
                        {t('dashboard.recentResults')}
                      </h3>
                      {visibleHistory.map((h, idx) => (
                        <HistoryItemCard
                          key={`${h.id || 'hist'}-${idx}`}
                          h={h}
                          packName={packNameById.get(h.packId) || t('dashboard.packTitleFallback')}
                          onRetry={handleRetryHistory}
                          onOpenDetails={handleOpenHistoryDetails}
                        />
                      ))}
                      <LoadMoreFooter
                        shownCount={visibleHistory.length}
                        totalCount={history.length}
                        onLoadMore={loadMoreHistory}
                      />
                    </div>
                  </>
                ) : (
                  <M3Card variant="outlined" className="border-dashed py-16 px-8 flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-[var(--md-sys-color-surface-container)] rounded-[20px] flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] mb-5">
                      <History className="w-8 h-8" />
                    </div>
                    <h3 className="m3-title text-lg text-[var(--md-sys-color-on-surface)] mb-2">
                      {t('dashboard.noHistoryTitle')}
                    </h3>
                    <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] max-w-xs mb-6">
                      {t('dashboard.noHistoryDesc')}
                    </p>
                    <M3Button variant="filled" onClick={() => setActiveTab('exam')}>
                      {t('dashboard.startExam')}
                    </M3Button>
                  </M3Card>
                )}
              </div>
            </TabErrorBoundary>
          </section>
        )}

        {visitedTabs.has('exam') && (
          <section
            role="tabpanel"
            id="exam-panel-exam"
            aria-labelledby="exam-tab-exam"
            hidden={activeTab !== 'exam'}
          >
            <TabErrorBoundary
              tabKey="exam"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <div className="space-y-5">
                <FinancialShieldCard
                  onPractice={() => {
                    if (questions.length > 0) {
                      handleStartExam();
                    } else {
                      setActiveTab('import');
                    }
                  }}
                />
                <M3Card variant="elevated" className="p-6 sm:p-8">
                <h2 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)] mb-1">
                  {t('dashboard.simTitle')}
                </h2>
                <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] mb-4">
                  {t('dashboard.simSubtitle')}
                </p>

                <div className="mb-6 rounded-[16px] bg-[var(--md-sys-color-secondary-container)]/50 border border-[var(--md-sys-color-outline-variant)]/45 px-4 py-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0">
                    <Wind className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--md-sys-color-on-surface)]">
                      {t('dashboard.stressReliefTitle')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {t('dashboard.stressReliefBody')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col xl:flex-row flex-wrap gap-3.5 mb-6 w-full min-w-0">
                  {(['joriy', 'oraliq', 'yakuniy', 'custom'] as const).map((type) => {
                    const selected = examType === type;
                    const typeName = t(`exam.type.${type}` as TranslationKey);
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setExamType(type)}
                        className={`w-full xl:w-[calc(50%-0.4375rem)] min-w-0 break-words p-5 rounded-[20px] border-2 text-left transition-all cursor-pointer m3-focus-ring ${
                          selected
                            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/45'
                            : 'border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] hover:border-[var(--md-sys-color-outline)]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                            {type === 'custom'
                              ? typeName
                              : t('exam.typeControl', { type: typeName })}
                          </span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-[var(--md-sys-color-primary)]" />}
                        </div>
                        <div className="m3-title text-base text-[var(--md-sys-color-on-surface)]">
                          {type === 'custom' ? t('exam.customLabel') : typeName}
                        </div>
                        <div className="text-xs text-[var(--md-sys-color-on-surface-variant)] font-medium mt-1 tabular-nums">
                          {t('dashboard.presetMeta', {
                            questions: EXAM_PRESETS[type].questions,
                            time: EXAM_PRESETS[type].time,
                          })}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-5 bg-[var(--md-sys-color-surface-container)] rounded-[20px] p-5 border border-[var(--md-sys-color-outline-variant)]/40">
                  <div className="flex flex-col xl:flex-row gap-4 w-full min-w-0">
                    <div className="flex-1 min-w-0">
                      <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-1.5 px-1">
                        {t('dashboard.questionCountLabel')}
                      </label>
                      <input
                        type="number"
                        disabled={examType !== 'custom'}
                        value={questionCount}
                        onChange={(e) => setQuestionCount(Number(e.target.value))}
                        className="w-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] rounded-[14px] px-4 py-3 font-semibold text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)] disabled:opacity-50 tabular-nums"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-1.5 px-1">
                        {t('dashboard.timeMinutesLabel')}
                      </label>
                      <input
                        type="number"
                        disabled={examType !== 'custom'}
                        value={timeLimit}
                        onChange={(e) => setTimeLimit(Number(e.target.value))}
                        className="w-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] rounded-[14px] px-4 py-3 font-semibold text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)] disabled:opacity-50 tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvanced(!showAdvanced)}
                      className="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] flex items-center gap-1 transition-colors px-1 cursor-pointer m3-focus-ring rounded"
                    >
                      {t('dashboard.advancedDifficulty')}
                      {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                    {showAdvanced && (
                      <div className="mt-3 space-y-3 px-1">
                        <div className="p-3.5 bg-[var(--md-sys-color-primary-container)]/50 border border-[var(--md-sys-color-primary)]/25 rounded-[14px]">
                          <p className="text-xs font-medium text-[var(--md-sys-color-on-primary-container)]">
                            {t('dashboard.recommendedDist')}
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {(['oson', 'orta', 'qiyin'] as const).map((lvl) => (
                            <div key={lvl}>
                              <label className="text-[11px] font-semibold uppercase text-[var(--md-sys-color-on-surface-variant)] block mb-1">
                                {t(`difficulty.${lvl}` as TranslationKey)}
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  disabled={examType !== 'custom'}
                                  value={difficulties[lvl]}
                                  onChange={(e) => setDifficulties({ ...difficulties, [lvl]: Number(e.target.value) })}
                                  className="w-full bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] rounded-[12px] p-2.5 text-xs font-semibold text-[var(--md-sys-color-on-surface)] disabled:opacity-50 tabular-nums"
                                />
                                <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-7 flex flex-col items-center gap-3.5">
                  {questions.length < questionCount && (
                    <div className="inline-flex items-center gap-2 text-[var(--md-sys-color-on-warning-container)] bg-[var(--md-sys-color-warning-container)] px-4 py-1.5 rounded-full text-xs font-semibold">
                      <AlertTriangle className="w-4 h-4" />
                      {t('dashboard.onlyNQuestions', { count: questions.length })}
                    </div>
                  )}
                  <M3Button
                    variant="filled"
                    size="lg"
                    onClick={handleStartExam}
                    disabled={questions.length === 0}
                    className="w-full md:w-auto md:min-w-[260px]"
                  >
                    {t('dashboard.startExam')}
                  </M3Button>
                  <p className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    {t('dashboard.examSummaryLine', { count: questionCount, time: timeLimit })}
                  </p>
                </div>
              </M3Card>
              </div>
            </TabErrorBoundary>
          </section>
        )}

        {visitedTabs.has('ai') && (
          <section
            role="tabpanel"
            id="exam-panel-ai"
            aria-labelledby="exam-tab-ai"
            hidden={activeTab !== 'ai'}
          >
            <TabErrorBoundary
              tabKey="ai"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <Suspense fallback={<M3LazyFallback variant="card" />}>
                <AIGenerator
                  onSave={handleSaveAIGenerated}
                  isLoading={isSaving}
                  initialText={resolvedDraftText}
                />
              </Suspense>
            </TabErrorBoundary>
          </section>
        )}

        {visitedTabs.has('hemis-matn') && (
          <section
            role="tabpanel"
            id="exam-panel-hemis-matn"
            aria-labelledby="exam-tab-hemis-matn"
            hidden={activeTab !== 'hemis-matn'}
          >
            <TabErrorBoundary
              tabKey="hemis-matn"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <Suspense fallback={<M3LazyFallback variant="card" />}>
                <HEMISTextGenerator onSave={handleSaveAIGenerated} isLoading={isSaving} />
              </Suspense>
            </TabErrorBoundary>
          </section>
        )}

        {visitedTabs.has('manual') && (
          <section
            role="tabpanel"
            id="exam-panel-manual"
            aria-labelledby="exam-tab-manual"
            hidden={activeTab !== 'manual'}
          >
            <TabErrorBoundary
              tabKey="manual"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <Suspense fallback={<M3LazyFallback variant="card" />}>
                <ManualHemISEditorPage
                  packId={selectedPackId}
                  packTitle={packNameById.get(selectedPackId) || ''}
                  onRefresh={handleManualRefresh}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                />
              </Suspense>
            </TabErrorBoundary>
          </section>
        )}

        {visitedTabs.has('import') && (
          <section
            role="tabpanel"
            id="exam-panel-import"
            aria-labelledby="exam-tab-import"
            hidden={activeTab !== 'import'}
          >
            <TabErrorBoundary
              tabKey="import"
              errorTitle={t('dashboard.tabErrorTitle')}
              retryLabel={t('common.retry')}
            >
              <div className="space-y-6">
                {/* Instruction Card */}
                <M3Card variant="outlined" className="overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowInstructions(!showInstructions)}
                    aria-expanded={showInstructions}
                    className="w-full px-6 py-4 flex items-center justify-between text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-low)] transition-colors cursor-pointer m3-focus-ring"
                  >
                    <div className="flex items-center gap-2.5">
                      <Info className="w-5 h-5" />
                      <span className="m3-label text-xs uppercase tracking-wider">
                        {t('dashboard.importGuideTitle')}
                      </span>
                    </div>
                    {showInstructions ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                  </button>
                  <AnimatePresence>
                    {showInstructions && (
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: 'auto' }}
                        exit={{ height: 0 }}
                        className="overflow-hidden bg-[var(--md-sys-color-surface-container-low)]"
                      >
                        <div className="p-6 border-t border-[var(--md-sys-color-outline-variant)]/40">
                          <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] mb-4 leading-relaxed">
                            {importGuideParts[0]}
                            <span className="text-[var(--md-sys-color-primary)] font-bold">++++</span>
                            {afterPlus[0]}
                            <span className="text-[var(--md-sys-color-primary)] font-bold">====</span>
                            {afterEq[0]}
                            <span className="text-[var(--md-sys-color-primary)] font-bold">#</span>
                            {afterEq[1] || ''}
                          </p>
                          <pre className="bg-[#0f172a] text-emerald-300 rounded-[16px] p-4 font-mono text-xs overflow-x-auto leading-relaxed">
                            {t('dashboard.importSample')}
                          </pre>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </M3Card>

                {/* Input Area */}
                <M3Card variant="elevated" className="p-5 sm:p-6 space-y-4">
                  {/* File Drag & Drop Upload Zone */}
                  <div
                    role="region"
                    aria-label={t('dashboard.uploadBtn')}
                    onDragEnter={handleDropZoneDragOver}
                    onDragOver={handleDropZoneDragOver}
                    onDragLeave={handleDropZoneDragLeave}
                    onDrop={handleDropZoneDrop}
                    className={`rounded-[18px] border-2 border-dashed p-4 sm:p-5 transition-colors ${
                      isDraggingFile
                        ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/35'
                        : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)]'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.csv,.json,.pdf,.docx"
                      onChange={handleFileInputChange}
                      className="hidden"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-[14px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                          {isExtractingFile ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Upload className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] break-words">
                            {isExtractingFile && processingFileName
                              ? t('dashboard.uploadingFile', { name: processingFileName })
                              : t('dashboard.uploadDropTitle')}
                          </p>
                          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                            {t('dashboard.uploadDropFormats')}
                          </p>
                        </div>
                      </div>
                      <M3Button
                        variant="tonal"
                        size="md"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isExtractingFile || isAiFormatting}
                        icon={
                          isExtractingFile ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Upload className="w-4 h-4" />
                          )
                        }
                        className="shrink-0"
                      >
                        {t('dashboard.uploadBtn')}
                      </M3Button>
                    </div>

                    {uploadedFileMeta && !isExtractingFile && (
                      <div className="mt-3 pt-3 border-t border-[var(--md-sys-color-outline-variant)]/40 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 min-w-0 text-[var(--md-sys-color-on-surface)]">
                          <FileText className="w-4 h-4 text-[var(--md-sys-color-primary)] shrink-0" />
                          <span className="font-semibold truncate">{uploadedFileMeta.name}</span>
                          <span className="text-[var(--md-sys-color-on-surface-variant)] shrink-0 tabular-nums">
                            · {uploadedFileMeta.sizeLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setUploadedFileMeta(null);
                            setFileWarning(null);
                          }}
                          aria-label={t('dashboard.clearFileAria')}
                          className="p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {fileWarning && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-[14px] bg-[var(--md-sys-color-warning-container)]/70 border border-[var(--md-sys-color-warning)]/35 text-xs font-medium text-[var(--md-sys-color-on-warning-container)]">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <p className="leading-relaxed">{fileWarning}</p>
                    </div>
                  )}

                  {showAiFormatAction && uploadedFileMeta?.fromFile && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-[14px] bg-[var(--md-sys-color-secondary-container)]/60 border border-[var(--md-sys-color-outline-variant)]/50 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)]">
                      <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-[var(--md-sys-color-primary)]" />
                      <p className="leading-relaxed">{t('dashboard.nonHemisNotice')}</p>
                    </div>
                  )}

                  <textarea
                    value={rawText}
                    onChange={(e) => {
                      setRawText(e.target.value);
                      if (fileWarning) setFileWarning(null);
                    }}
                    aria-label={t('dashboard.importTextareaAria')}
                    placeholder={t('dashboard.importTextareaPlaceholder')}
                    className="w-full h-80 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[18px] p-5 text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/50 outline-none focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)] resize-none transition-colors"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="m3-label text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                      {t('common.charsCount', { count: rawText.length })}
                    </span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {showAiFormatAction && (
                        <M3Button
                          variant="tonal"
                          onClick={handleAiFormatHemis}
                          disabled={isAiFormatting || isExtractingFile || isParsing}
                          icon={
                            isAiFormatting ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )
                          }
                        >
                          {isAiFormatting ? t('dashboard.aiFormattingBtn') : t('dashboard.aiFormatBtn')}
                        </M3Button>
                      )}
                      <M3Button
                        variant="filled"
                        onClick={handleParse}
                        disabled={isParsing || isExtractingFile || isAiFormatting || !rawText.trim()}
                        icon={isParsing ? <Loader2 className="w-4 h-4 animate-spin" /> : undefined}
                      >
                        {t('dashboard.checkQuestions')}
                      </M3Button>
                    </div>
                  </div>
                </M3Card>

                {/* Parse Results */}
                {parseResult && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="space-y-5 pb-20"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] p-5 rounded-[22px] shadow-[var(--md-sys-elevation-2)] flex items-center justify-between">
                        <div>
                          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                            {t('dashboard.checkResultLabel')}
                          </span>
                          <p className="font-bold text-lg tabular-nums">
                            {t('dashboard.foundQuestionsCount', { count: parseResult.questions.length })}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                            {t('dashboard.selectedLabel')}
                          </span>
                          <p className="font-bold text-lg tabular-nums">
                            {t('common.countUnit', { count: selectedIndexes.size })}
                          </p>
                        </div>
                      </div>

                      {parseResult.errors.length > 0 && (
                        <div className="bg-[var(--md-sys-color-warning-container)]/60 border border-[var(--md-sys-color-warning)]/30 p-4 rounded-[20px] space-y-2">
                          {parseResult.errors.map((err: any, i: number) => {
                            const errMsg = err.code
                              ? t(`parser.${err.code}` as TranslationKey, {
                                  num: err.questionNumber,
                                  count: err.count ?? 0,
                                })
                              : err.message;
                            return (
                              <div
                                key={i}
                                className="flex gap-2 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] bg-[var(--md-sys-color-error-container)] p-3 rounded-[14px]"
                              >
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <p>
                                  <span className="font-bold uppercase">
                                    {t('dashboard.lineErrorPrefix', { line: err.line })}
                                  </span>{' '}
                                  {errMsg}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3.5">
                      {visibleImportQuestions.map((q: any, idx: number) => {
                        const isChecked = selectedIndexes.has(idx);
                        return (
                          <div
                            key={idx}
                            className={`m3-list-item-opt rounded-[22px] bg-[var(--md-sys-color-surface-container-lowest)] border p-5 transition-colors shadow-[var(--md-sys-elevation-1)] ${
                              isChecked
                                ? 'border-[var(--md-sys-color-primary)]/50'
                                : 'border-[var(--md-sys-color-outline-variant)]/40 opacity-60'
                            }`}
                          >
                            <div className="flex items-start gap-3.5">
                              <button
                                type="button"
                                onClick={() => toggleSelection(idx)}
                                aria-label={t('ai.selectQuestionAria', { num: idx + 1 })}
                                className={`w-6 h-6 mt-0.5 rounded-[8px] flex items-center justify-center transition-colors border-2 shrink-0 cursor-pointer m3-focus-ring ${
                                  isChecked
                                    ? 'bg-[var(--md-sys-color-primary)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                                    : 'bg-transparent border-[var(--md-sys-color-outline)] text-transparent'
                                }`}
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>

                              <div className="flex-1 space-y-3.5 min-w-0">
                                <p className="font-semibold text-[var(--md-sys-color-on-surface)] leading-relaxed">
                                  {q.text}
                                </p>

                                <div className="flex flex-col gap-2 w-full min-w-0">
                                  {q.options.map((opt: string, i: number) => {
                                    const isRight = i === q.correctIndex;
                                    return (
                                      <div
                                        key={i}
                                        className={`p-3 rounded-[14px] text-xs flex items-center gap-2 border min-w-0 ${
                                          isRight
                                            ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-semibold border-[var(--md-sys-color-success)]/35'
                                            : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] border-transparent'
                                        }`}
                                      >
                                        <div
                                          className={`w-5 h-5 rounded-[6px] flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                            isRight
                                              ? 'bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)]'
                                              : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                                          }`}
                                        >
                                          {String.fromCharCode(65 + i)}
                                        </div>
                                        <span className="break-words">{opt}</span>
                                      </div>
                                    );
                                  })}
                                </div>

                                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[var(--md-sys-color-outline-variant)]/40">
                                  <div className="flex bg-[var(--md-sys-color-surface-container)] p-1 rounded-[12px] gap-1">
                                    {(['oson', 'orta', 'qiyin'] as const).map((d) => (
                                      <button
                                        key={d}
                                        type="button"
                                        onClick={() => updateQuestionData(idx, { difficulty: d })}
                                        className={`px-3 py-1 rounded-[8px] text-[11px] font-semibold uppercase tracking-wide transition-colors cursor-pointer ${
                                          q.difficulty === d
                                            ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                                            : 'text-[var(--md-sys-color-on-surface-variant)]'
                                        }`}
                                      >
                                        {t(`difficulty.${d}` as TranslationKey)}
                                      </button>
                                    ))}
                                  </div>
                                  <div className="flex-1 min-w-[140px]">
                                    <input
                                      type="text"
                                      placeholder={t('dashboard.addTopicPlaceholder')}
                                      value={q.topic || ''}
                                      onChange={(e) => updateQuestionData(idx, { topic: e.target.value })}
                                      className="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)]/60 rounded-[12px] text-xs font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 px-3 py-1.5 outline-none focus:border-[var(--md-sys-color-primary)]"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <LoadMoreFooter
                        shownCount={visibleImportQuestions.length}
                        totalCount={parseResult.questions.length}
                        onLoadMore={loadMoreImport}
                      />
                    </div>

                    {/* Floating Glass Save Bar */}
                    <div className="fixed tg-safe-fab-bottom md:bottom-5 left-0 md:left-[84px] right-0 px-4 sm:px-6 z-30 pointer-events-none">
                      <div className="max-w-4xl mx-auto flex justify-end pointer-events-auto">
                        <div className="m3-glass-elevated p-2 rounded-full shadow-[var(--md-sys-elevation-3)]">
                          <M3Button
                            variant="filled"
                            size="lg"
                            onClick={handleSaveImport}
                            disabled={isSaving || selectedIndexes.size === 0}
                            icon={
                              isSaving ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Save className="w-5 h-5" />
                              )
                            }
                          >
                            {isSaving
                              ? t('common.savingProgress', { percent: saveProgress })
                              : t('dashboard.saveSelectedCount', { count: selectedIndexes.size })}
                          </M3Button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </div>
            </TabErrorBoundary>
          </section>
        )}
      </main>

      {/* Toast Notification */}
      <M3Snackbar
        message={toast ? toast.message : null}
        tone={toast?.type === 'error' ? 'error' : toast?.type === 'warning' ? 'warning' : 'success'}
        icon={
          toast?.type === 'error' || toast?.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : (
            <CheckCircle2 className="w-4 h-4" />
          )
        }
      />

      {/* New Pack Modal */}
      <M3Dialog
        isOpen={showNewPackModal}
        onClose={() => setShowNewPackModal(false)}
        title={t('dashboard.newPackDialogTitle')}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 w-full max-w-full min-w-0">
            <M3Button variant="text" onClick={() => setShowNewPackModal(false)}>
              {t('common.cancel')}
            </M3Button>
            <M3Button variant="filled" onClick={handleCreatePack} disabled={!newPackName.trim()}>
              {t('common.create')}
            </M3Button>
          </div>
        }
      >
        <div className="w-full max-w-full min-w-0 overflow-x-hidden box-border pl-[max(1rem,var(--tg-safe-left,env(safe-area-inset-left,0px)))] pr-[max(1rem,var(--tg-safe-right,env(safe-area-inset-right,0px)))] py-5 sm:p-6 space-y-5">
          <M3TextField
            label={t('modals.packNameLabel')}
            value={newPackName}
            onChange={(e) => setNewPackName(e.target.value)}
            placeholder={t('dashboard.newPackDialogPlaceholder')}
          />

          <div className="w-full max-w-full min-w-0">
            <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2.5">
              {t('dashboard.colorLabel')}
            </span>
            <div className="flex flex-wrap gap-3 w-full max-w-full min-w-0">
              {COLORS.map((c) => {
                const selected = newPackColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={t('dashboard.colorAria', { color: c })}
                    aria-pressed={selected}
                    onClick={() => setNewPackColor(c)}
                    className={`w-10 h-10 rounded-[12px] shrink-0 transition-all cursor-pointer m3-focus-ring ${
                      selected ? 'ring-3 ring-offset-2 ring-[var(--md-sys-color-primary)] scale-110' : 'opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: PACK_COLOR_HEX[c] || PACK_COLOR_HEX.indigo }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </M3Dialog>

      <AnimatePresence>
        {showPackSelectionModal && (
          <Suspense key="pack-selection-modal" fallback={<M3LazyFallback variant="modal" />}>
            <PackSelectionModal
              packs={packs}
              onSelect={(id) => performSave(id, pendingQuestions)}
              onCreateAndSelect={handleCreateAndSave}
              onClose={() => setShowPackSelectionModal(false)}
              isSaving={isSaving}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
}
