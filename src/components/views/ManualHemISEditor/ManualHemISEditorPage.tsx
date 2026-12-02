import React, { useEffect, useState, useRef, useCallback } from 'react';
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
} from 'lucide-react';
import { useManualEditor } from '../../../hooks/useManualEditor';
import { useAutoSave, clearDraft } from '../../../hooks/useAutoSave';
import { useValidation } from '../../../hooks/useValidation';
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
}

const ManualHemISEditorPage = ({ packId, packTitle, onRefresh, onBack }: ManualHemISEditorPageProps) => {
  const { t } = useLanguage();
  const { state, dispatch } = useManualEditor(packId, packTitle);
  const [isSaving, setIsSaving] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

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

  const handleSave = async () => {
    if (!packId || errors.length > 0) return;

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

  const filteredQuestions = state.questions.filter((q) =>
    q.text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeQuestion = state.questions[state.activeQuestionIndex];

  return (
    <M3Card variant="elevated" className="flex flex-col overflow-hidden">
      <ValidationBanner
        errors={errors}
        onGoToError={(idx) => dispatch({ type: 'SET_ACTIVE_QUESTION', index: idx })}
      />

      {/* Editor Header */}
      <div className="bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)]/50 px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3">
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
            disabled={isSaving || errors.length > 0}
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

      <div className="flex-1 flex flex-col lg:flex-row min-h-[540px]">
        {/* Left Sidebar: Question List */}
        <div className="w-full lg:w-76 border-b lg:border-b-0 lg:border-r border-[var(--md-sys-color-outline-variant)]/50 bg-[var(--md-sys-color-surface-container-low)] flex flex-col max-h-[300px] lg:max-h-[720px]">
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
              <div className="text-center py-8 px-4">
                <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                  {t('manual.noQuestions')}
                </p>
              </div>
            )}

            {filteredQuestions.map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                index={state.questions.indexOf(q)}
                isActive={state.activeQuestionIndex === state.questions.indexOf(q)}
                onClick={() => dispatch({ type: 'SET_ACTIVE_QUESTION', index: state.questions.indexOf(q) })}
                hasErrors={errors.some((e) => e.questionIndex === state.questions.indexOf(q))}
              />
            ))}
          </div>

          <div className="p-3.5 bg-[var(--md-sys-color-surface-container)] border-t border-[var(--md-sys-color-outline-variant)]/40">
            <M3Button
              variant="outlined"
              fullWidth
              onClick={() => dispatch({ type: 'ADD_QUESTION' })}
              icon={<Plus className="w-4 h-4" />}
            >
              {t('manual.newQuestion')}
            </M3Button>
          </div>
        </div>

        {/* Right Content: Active Question Form */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-8 custom-scrollbar bg-[var(--md-sys-color-surface-container-lowest)]">
          <AnimatePresence mode="wait">
            {activeQuestion ? (
              <motion.div
                key={activeQuestion.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="max-w-3xl mx-auto"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] w-10 h-10 rounded-[14px] flex items-center justify-center font-bold text-sm tabular-nums">
                      {state.activeQuestionIndex + 1}
                    </div>
                    <h3 className="m3-headline text-xl text-[var(--md-sys-color-on-surface)]">
                      {t('manual.editTitle')}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'DELETE_QUESTION', index: state.activeQuestionIndex })}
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
              <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center p-4">
                <div className="bg-[var(--md-sys-color-surface-container-low)] p-8 sm:p-10 rounded-[28px] border border-[var(--md-sys-color-outline-variant)]/50 max-w-sm">
                  <div className="w-16 h-16 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] rounded-[20px] flex items-center justify-center mx-auto mb-5">
                    <Plus className="w-8 h-8" />
                  </div>
                  <h3 className="m3-title text-xl text-[var(--md-sys-color-on-surface)] mb-2">
                    {t('manual.emptyTitle')}
                  </h3>
                  <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] mb-6 leading-relaxed">
                    {t('manual.emptyDesc')}
                  </p>
                  <M3Button variant="filled" fullWidth onClick={() => dispatch({ type: 'ADD_QUESTION' })}>
                    {t('common.start')}
                  </M3Button>
                </div>
              </div>
            )}
          </AnimatePresence>
        </div>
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
