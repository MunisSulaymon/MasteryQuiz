import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Save,
  Upload,
  ArrowLeft,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Search,
  Sparkles,
  FileText,
} from 'lucide-react';
import { useManualEditor } from '../../../hooks/useManualEditor';
import { useAutoSave, clearDraft } from '../../../hooks/useAutoSave';
import { useValidation } from '../../../hooks/useValidation';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { dataService } from '../../../services/dataService';
import QuestionCard from './QuestionCard';
import QuestionFormPanel from './QuestionFormPanel';
import ValidationBanner from './ValidationBanner';
import BulkImportModal from './BulkImportModal';
import { M3Button, M3Card, M3Snackbar } from '../../m3/M3Primitives';
import { useLanguage } from '../../../context/LanguageContext';

interface ManualHemISEditorPageProps {
  packId: string | null;
  packTitle: string;
  onRefresh: () => void;
  onBack?: () => void;
  onNavigateTab?: (tab: 'import' | 'ai') => void;
}

const ManualHemISEditorPage = ({
  packId,
  packTitle,
  onRefresh,
  onBack,
  onNavigateTab,
}: ManualHemISEditorPageProps) => {
  const { t } = useLanguage();
  const { state, dispatch } = useManualEditor(packId, packTitle);
  const [isSaving, setIsSaving] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const isDesktopOrTablet = useMediaQuery('(min-width: 768px)');
  const [mobilePane, setMobilePane] = useState<'list' | 'editor'>('list');

  const errors = useValidation(state.questions);

  const loadedPackIdRef = useRef<string | null>(null);
  const restoredDraftPackRef = useRef<string | null>(null);

  const handleDraftFound = useCallback(
    (draft: ReturnType<typeof useManualEditor>['state']) => {
      if (draft.packId && draft.packId === packId) {
        restoredDraftPackRef.current = draft.packId;
        dispatch({ type: 'RESTORE_DRAFT', state: draft });
      }
    },
    [packId, dispatch]
  );

  useAutoSave(state, handleDraftFound);

  useEffect(() => {
    setMobilePane('list');
  }, [packId]);

  useEffect(() => {
    if (!packId) return;
    if (loadedPackIdRef.current === packId) return;
    loadedPackIdRef.current = packId;

    let cancelled = false;
    const loadQuestions = async () => {
      try {
        const questions = await dataService.getQuestionsByPack(packId);
        if (cancelled || restoredDraftPackRef.current === packId) return;
        dispatch({ type: 'LOAD_PACK', packId, packTitle, questions });
      } catch (err) {
        console.error('Failed to load questions', err);
      }
    };
    loadQuestions();
    return () => {
      cancelled = true;
    };
  }, [packId, packTitle, dispatch]);

  const handleCreateBlankQuestion = useCallback(() => {
    dispatch({ type: 'ADD_QUESTION' });
    if (!isDesktopOrTablet) {
      setMobilePane('editor');
    }
  }, [dispatch, isDesktopOrTablet]);

  const handleSelectQuestion = useCallback(
    (index: number) => {
      dispatch({ type: 'SET_ACTIVE_QUESTION', index });
      if (!isDesktopOrTablet) {
        setMobilePane('editor');
      }
    },
    [dispatch, isDesktopOrTablet]
  );

  const handleDeleteActiveQuestion = useCallback(() => {
    const remainingCount = state.questions.length - 1;
    dispatch({ type: 'DELETE_QUESTION', index: state.activeQuestionIndex });
    if (!isDesktopOrTablet && remainingCount <= 0) {
      setMobilePane('list');
    }
  }, [state.questions.length, state.activeQuestionIndex, dispatch, isDesktopOrTablet]);

  const handleSave = async () => {
    if (!packId || errors.length > 0 || state.questions.length === 0) return;

    setIsSaving(true);
    try {
      await dataService.saveQuestionsBatch(packId, state.questions);
      dispatch({ type: 'MARK_SAVED' });
      clearDraft(packId);
      setToast({ message: t('manual.savedToast'), type: 'success' });
      onRefresh();
    } catch (err: any) {
      setToast({
        message: t('common.errorPrefix', { message: err?.message || t('common.unknownError') }),
        type: 'error',
      });
    } finally {
      setIsSaving(false);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const filteredQuestions = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (!normalizedQuery) return state.questions;
    return state.questions.filter((q) => q.text.toLowerCase().includes(normalizedQuery));
  }, [state.questions, searchQuery]);

  const questionIndexMap = useMemo(() => {
    const map = new Map<typeof state.questions[number], number>();
    state.questions.forEach((q, idx) => map.set(q, idx));
    return map;
  }, [state.questions]);

  const errorIndexSet = useMemo(
    () => new Set(errors.map((e) => e.questionIndex)),
    [errors]
  );

  const activeQuestion = state.questions[state.activeQuestionIndex];
  const showListPane = isDesktopOrTablet || mobilePane === 'list';
  const showEditorPane = isDesktopOrTablet || mobilePane === 'editor';

  const renderGuidedEmptyState = (compact = false) => (
    <div
      key={compact ? 'guided-empty-compact' : 'guided-empty'}
      className={`h-full flex flex-col items-center justify-center text-center ${
        compact ? 'py-6 px-3' : 'min-h-[420px] p-4 sm:p-6'
      }`}
    >
      <div className="m3-glass-elevated bg-[var(--md-sys-color-surface-container-low)] p-6 sm:p-9 rounded-[28px] border border-[var(--md-sys-color-outline-variant)]/60 max-w-md w-full space-y-6 shadow-[var(--md-sys-elevation-1)]">
        <div className="w-14 h-14 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[18px] flex items-center justify-center mx-auto">
          <FileText className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h3 className="m3-headline text-xl sm:text-2xl text-[var(--md-sys-color-on-surface)] text-balance">
            {t('manual.emptyTitle')}
          </h3>
          <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
            {t('manual.emptyDesc')}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 w-full">
          <M3Button
            variant="filled"
            size="md"
            fullWidth
            onClick={handleCreateBlankQuestion}
            icon={<Plus className="w-4 h-4" />}
          >
            {t('manual.emptyCreateBtn')}
          </M3Button>

          <M3Button
            variant="tonal"
            size="md"
            fullWidth
            onClick={() => (onNavigateTab ? onNavigateTab('import') : setShowBulkModal(true))}
            icon={<Upload className="w-4 h-4" />}
          >
            {t('manual.emptyImportBtn')}
          </M3Button>

          <M3Button
            variant="outlined"
            size="md"
            fullWidth
            onClick={() => (onNavigateTab ? onNavigateTab('ai') : setShowBulkModal(true))}
            icon={<Sparkles className="w-4 h-4" />}
          >
            {t('manual.emptyAiBtn')}
          </M3Button>
        </div>
      </div>
    </div>
  );

  return (
    <M3Card variant="elevated" className="flex flex-col overflow-hidden">
      <ValidationBanner
        errors={errors}
        onGoToError={(idx) => {
          dispatch({ type: 'SET_ACTIVE_QUESTION', index: idx });
          if (!isDesktopOrTablet) {
            setMobilePane('editor');
          }
        }}
      />

      {/* Editor Header */}
      <div className="bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)]/50 px-4 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={t('common.backShort')}
              className="w-10 h-10 hover:bg-[var(--md-sys-color-surface-container)] rounded-full flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
            >
              <ArrowLeft className="w-5 h-5 text-[var(--md-sys-color-on-surface-variant)]" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="m3-title text-lg text-[var(--md-sys-color-on-surface)] truncate">{t('manual.title')}</h2>
            <p className="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] truncate">
              {packTitle || t('dashboard.defaultPackName')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <M3Button
            variant="tonal"
            size="sm"
            onClick={() => setShowBulkModal(true)}
            icon={<Upload className="w-4 h-4" />}
          >
            {t('manual.importBtn')}
          </M3Button>

          <M3Button
            variant="filled"
            size="sm"
            onClick={handleSave}
            disabled={isSaving || !packId || errors.length > 0 || state.questions.length === 0}
            icon={
              isSaving ? (
                <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )
            }
          >
            {t('common.save')}
          </M3Button>
        </div>
      </div>

      <div className="flex-1 flex flex-col md:flex-row min-h-[540px] relative overflow-hidden">
        {/* Left Sidebar: Question List */}
        {showListPane && (
          <div className="w-full md:w-76 lg:w-80 md:border-r border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)] flex flex-col md:max-h-[760px] shrink-0">
            <div className="p-3.5 border-b border-[var(--md-sys-color-outline-variant)]/40">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                <input
                  type="text"
                  aria-label={t('dashboard.searchInputAria')}
                  placeholder={t('common.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]/60 rounded-[14px] text-sm font-medium text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)]/60 outline-none focus:border-[var(--md-sys-color-primary)]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 custom-scrollbar">
              {filteredQuestions.length === 0 && (
                !isDesktopOrTablet && state.questions.length === 0 && !searchQuery ? (
                  renderGuidedEmptyState(true)
                ) : (
                  <div className="text-center py-8 px-4">
                    <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                      {t('manual.noQuestions')}
                    </p>
                  </div>
                )
              )}

              {filteredQuestions.map((q) => {
                const realIdx = questionIndexMap.get(q) ?? 0;
                return (
                  <QuestionCard
                    key={`${q.id || 'q'}-${realIdx}`}
                    question={q}
                    index={realIdx}
                    isActive={isDesktopOrTablet && state.activeQuestionIndex === realIdx}
                    onSelect={handleSelectQuestion}
                    hasErrors={errorIndexSet.has(realIdx)}
                  />
                );
              })}
            </div>

            <div className="p-3.5 bg-[var(--md-sys-color-surface-container)] border-t border-[var(--md-sys-color-outline-variant)]/40">
              <M3Button
                variant="outlined"
                fullWidth
                onClick={handleCreateBlankQuestion}
                icon={<Plus className="w-4 h-4" />}
              >
                {t('manual.newQuestion')}
              </M3Button>
            </div>
          </div>
        )}

        {/* Right Content: Active Question Form or Guided Empty State */}
        {showEditorPane && (
          <motion.div
            key={isDesktopOrTablet ? 'desktop-editor-pane' : 'mobile-editor-pane'}
            initial={!isDesktopOrTablet ? { opacity: 0, x: 20 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 overflow-y-auto p-4 sm:p-7 lg:p-8 custom-scrollbar bg-[var(--md-sys-color-surface-container-lowest)]"
          >
            {!isDesktopOrTablet && (
              <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--md-sys-color-outline-variant)]/40">
                <M3Button
                  variant="tonal"
                  size="sm"
                  onClick={() => setMobilePane('list')}
                  icon={<ArrowLeft className="w-4 h-4" />}
                >
                  {t('manual.backToList')}
                </M3Button>
                {activeQuestion && (
                  <span className="m3-label text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    {t('manual.questionNumberBadge', { num: state.activeQuestionIndex + 1 })}
                  </span>
                )}
              </div>
            )}

            <AnimatePresence mode="wait">
              {activeQuestion ? (
                <motion.div
                  key={activeQuestion.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.16 }}
                  className="max-w-3xl mx-auto"
                >
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-3">
                      <div className="bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] w-10 h-10 rounded-[14px] flex items-center justify-center font-bold text-sm tabular-nums shrink-0">
                        {state.activeQuestionIndex + 1}
                      </div>
                      <h3 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">
                        {t('manual.editTitle')}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={handleDeleteActiveQuestion}
                      className="w-10 h-10 text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/60 rounded-full flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
                      title={t('dashboard.deleteQuestionAria')}
                      aria-label={t('dashboard.deleteQuestionAria')}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>

                  <QuestionFormPanel
                    question={activeQuestion}
                    onUpdateStem={(text) => dispatch({ type: 'UPDATE_STEM', stem: text })}
                    onUpdateOption={(idx, text) => dispatch({ type: 'UPDATE_OPTION', index: idx, text })}
                    onSetCorrect={(idx) => dispatch({ type: 'SET_CORRECT', index: idx })}
                    onUpdateMetadata={(updates) => dispatch({ type: 'UPDATE_METADATA', updates })}
                    errors={errors.filter((e) => e.questionIndex === state.activeQuestionIndex)}
                  />
                </motion.div>
              ) : (
                renderGuidedEmptyState(false)
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Bulk Import Modal */}
      <BulkImportModal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        onImport={(questions) => dispatch({ type: 'BULK_IMPORT', questions })}
      />

      {/* Toast Notification */}
      <M3Snackbar
        message={toast ? toast.message : null}
        tone={toast?.type === 'error' ? 'error' : 'success'}
        icon={
          toast?.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />
        }
      />
    </M3Card>
  );
};

export default ManualHemISEditorPage;
