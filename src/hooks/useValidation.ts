import { useMemo } from 'react';
import { EditorQuestion } from '../hooks/useManualEditor';
import { useLanguage } from '../context/LanguageContext';

export interface ValidationError {
  questionIndex: number;
  field: 'stem' | 'options' | 'correct' | 'duplicates';
  message: string;
}

export const useValidation = (questions: EditorQuestion[]) => {
  const { t } = useLanguage();

  const errors = useMemo(() => {
    const list: ValidationError[] = [];

    questions.forEach((q, idx) => {
      // Stem
      const trimmedStem = (q.text || '').trim();
      if (!trimmedStem) {
        list.push({ questionIndex: idx, field: 'stem', message: t('validation.stemEmpty') });
      } else if (trimmedStem.length < 10) {
        list.push({ questionIndex: idx, field: 'stem', message: t('validation.stemTooShort') });
      }

      // Options
      if (!q.options || q.options.length !== 4) {
        list.push({ questionIndex: idx, field: 'options', message: t('validation.optionsCount') });
      } else {
        q.options.forEach((opt, optIdx) => {
          if (!opt.trim()) {
            list.push({
              questionIndex: idx,
              field: 'options',
              message: t('validation.optionEmpty', { letter: String.fromCharCode(65 + optIdx) }),
            });
          }
        });

        // Duplicates
        const unique = new Set(q.options.map((o) => o.toLowerCase().trim()));
        if (unique.size !== q.options.length) {
          list.push({ questionIndex: idx, field: 'duplicates', message: t('validation.duplicates') });
        }
      }

      // Correct Index
      if (q.correctIndex < 0 || q.correctIndex > 3) {
        list.push({ questionIndex: idx, field: 'correct', message: t('validation.noCorrect') });
      }
    });

    return list;
  }, [questions, t]);

  return errors;
};
