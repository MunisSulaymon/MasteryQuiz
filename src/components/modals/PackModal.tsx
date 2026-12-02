import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Palette } from 'lucide-react';
import { QuizPack } from '../../types';
import { normalizeUzbekText } from '../../utils';
import { useLanguage } from '../../context/LanguageContext';
import { useTelegramMainButton } from '../../context/TelegramContext';
import { M3Button, M3Chip, M3Dialog, M3TextField } from '../m3/M3Primitives';

interface PackModalProps {
  onClose: () => void;
  onSave: (pack: Partial<QuizPack>) => void;
  initialPack?: QuizPack;
}

const COLORS = [
  { id: 'indigo', label: 'Indigo', hex: '#6366f1' },
  { id: 'emerald', label: 'Emerald', hex: '#10b981' },
  { id: 'rose', label: 'Rose', hex: '#f43f5e' },
  { id: 'amber', label: 'Amber', hex: '#f59e0b' },
  { id: 'violet', label: 'Violet', hex: '#8b5cf6' },
];

export default function PackModal({ onClose, onSave, initialPack }: PackModalProps) {
  const { t } = useLanguage();
  const [name, setName] = useState(initialPack?.name || '');
  const [color, setColor] = useState(initialPack?.color || 'indigo');
  const [deleteOption, setDeleteOption] = useState<any>(initialPack?.deleteAt ? 'custom' : 'never');
  const [customDate, setCustomDate] = useState(
    initialPack?.deleteAt ? new Date(initialPack.deleteAt).toISOString().split('T')[0] : ''
  );

  const deleteOptions = [
    { label: t('modals.packNeverDelete'), value: 'never' },
    { label: t('modals.packDays', { days: 30 }), value: 30 },
    { label: t('modals.packDays', { days: 60 }), value: 60 },
    { label: t('modals.packDays', { days: 90 }), value: 90 },
    { label: t('modals.packCustomDate'), value: 'custom' },
    { label: t('modals.packOnExamDate'), value: 'exam' },
  ];

  const handleSave = () => {
    if (!name.trim()) return;

    let deleteAt: number | null = null;
    if (deleteOption === 'custom' || deleteOption === 'exam') {
      if (customDate) {
        const date = new Date(customDate);
        if (deleteOption === 'exam') {
          date.setDate(date.getDate() + 1);
        }
        deleteAt = date.getTime();
      }
    } else if (typeof deleteOption === 'number') {
      const date = new Date();
      date.setDate(date.getDate() + deleteOption);
      deleteAt = date.getTime();
    }

    onSave({
      name: normalizeUzbekText(name),
      color,
      deleteAt,
    });
  };

  const nativeMainActive = useTelegramMainButton('pack-modal', {
    text: initialPack ? t('modals.packSaveChanges') : t('modals.packCreateBtn'),
    onClick: handleSave,
    disabled: !name.trim(),
    visible: true,
  });

  return (
    <M3Dialog
      isOpen={true}
      onClose={onClose}
      title={initialPack ? t('modals.packEditTitle') : t('modals.packCreateTitle')}
      icon={<Palette className="w-5 h-5" />}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-3">
          <M3Button variant="text" onClick={onClose}>
            {t('common.cancel')}
          </M3Button>
          {!nativeMainActive && (
            <M3Button variant="filled" onClick={handleSave} disabled={!name.trim()}>
              {initialPack ? t('modals.packSaveChanges') : t('modals.packCreateBtn')}
            </M3Button>
          )}
        </div>
      }
    >
      <div className="w-full max-w-full min-w-0 overflow-x-hidden box-border px-[max(1rem,var(--tg-safe-left,env(safe-area-inset-left,0px)))] pr-[max(1rem,var(--tg-safe-right,env(safe-area-inset-right,0px)))] py-5 sm:p-8 space-y-6">
        <M3TextField
          label={t('modals.packNameLabel')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('modals.packNamePlaceholder')}
        />

        <div className="w-full max-w-full min-w-0">
          <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-3">
            {t('modals.packColorTag')}
          </span>
          <div className="flex flex-wrap gap-3 w-full max-w-full min-w-0">
            {COLORS.map((c) => {
              const selected = color === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-label={t('modals.packColorAria', { label: c.label })}
                  aria-pressed={selected}
                  onClick={() => setColor(c.id)}
                  className={`w-10 h-10 rounded-full transition-transform hover:scale-110 flex items-center justify-center text-white shrink-0 cursor-pointer m3-focus-ring ${
                    selected ? 'ring-3 ring-offset-2 ring-[var(--md-sys-color-primary)] scale-110' : ''
                  }`}
                  style={{ backgroundColor: c.hex }}
                >
                  {selected && <Check className="w-5 h-5 stroke-[3]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="w-full max-w-full min-w-0">
          <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2.5">
            {t('modals.packAutoDelete')}
          </span>
          <div className="w-full max-w-full min-w-0 overflow-x-auto no-scrollbar py-0.5 px-0.5">
            <div className="flex flex-wrap gap-2 w-full max-w-full min-w-0">
              {deleteOptions.map((opt) => (
                <M3Chip
                  key={String(opt.value)}
                  selected={deleteOption === opt.value}
                  onClick={() => setDeleteOption(opt.value)}
                  className="max-w-full"
                >
                  {opt.label}
                </M3Chip>
              ))}
            </div>
          </div>
        </div>

        <AnimatePresence>
          {(deleteOption === 'custom' || deleteOption === 'exam') && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="w-full max-w-full min-w-0 overflow-hidden"
            >
              <div className="pt-1 w-full max-w-full min-w-0">
                <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2">
                  {deleteOption === 'exam' ? t('modals.packExamDate') : t('modals.packTargetDate')}
                </label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full max-w-full min-w-0 box-border px-4 py-3 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[14px] font-semibold text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
                />
                {deleteOption === 'exam' && (
                  <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-2">
                    {t('modals.packExamDeleteNote')}
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </M3Dialog>
  );
}
