import { useEffect, useRef } from 'react';
import { EditorState } from './useManualEditor';
import { storageDebounce } from '../utils/storageDebounce';

const DRAFT_KEY_PREFIX = 'masteryquiz_manual_draft_';
const DRAFT_SAVE_DEBOUNCE_MS = 500;

export const useAutoSave = (state: EditorState, onDraftFound: (draft: EditorState) => void) => {
  const isInitialMount = useRef(true);

  useEffect(() => {
    if (isInitialMount.current && state.packId) {
      const draftJson = localStorage.getItem(`${DRAFT_KEY_PREFIX}${state.packId}`);
      if (draftJson) {
        try {
          const draft = JSON.parse(draftJson) as EditorState;
          const hasUnsavedInDraft = draft.questions.some(q => q.isDirty);
          if (hasUnsavedInDraft) {
            onDraftFound(draft);
          }
        } catch (e) {
          console.error("Draft parsing failed", e);
        }
      }
      isInitialMount.current = false;
    }
  }, [state.packId, onDraftFound]);

  useEffect(() => {
    if (!state.packId) return;
    const draftKey = `${DRAFT_KEY_PREFIX}${state.packId}`;
    const hasUnsaved = state.questions.some(q => q.isDirty);
    if (!hasUnsaved) return;

    storageDebounce.schedule(
      draftKey,
      () => {
        try {
          localStorage.setItem(draftKey, JSON.stringify(state));
        } catch (e) {
          console.error("Failed to persist manual draft", e);
        }
      },
      DRAFT_SAVE_DEBOUNCE_MS
    );
  }, [state]);

  // Handle page leave warning
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasUnsaved = state.questions.some(q => q.isDirty);
      if (hasUnsaved) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [state.questions]);
};

export const clearDraft = (packId: string) => {
  const draftKey = `${DRAFT_KEY_PREFIX}${packId}`;
  storageDebounce.cancel(draftKey);
  localStorage.removeItem(draftKey);
};
