import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Palette } from 'lucide-react';
import { QuizPack } from '../../types';
import { normalizeUzbekText } from '../../utils';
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

const DELETE_OPTIONS = [
  { label: 'Never delete', value: 'never' },
  { label: '30 days', value: 30 },
  { label: '60 days', value: 60 },
  { label: '90 days', value: 90 },
  { label: 'Custom date', value: 'custom' },
  { label: 'On exam date', value: 'exam' },
];

export default function PackModal({ onClose, onSave, initialPack }: PackModalProps) {
  const [name, setName] = useState(initialPack?.name || '');
  const [color, setColor] = useState(initialPack?.color || 'indigo');
  const [deleteOption, setDeleteOption] = useState<any>(initialPack?.deleteAt ? 'custom' : 'never');
  const [customDate, setCustomDate] = useState(
    initialPack?.deleteAt ? new Date(initialPack.deleteAt).toISOString().split('T')[0] : ''
  );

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

  return (
    <M3Dialog
      isOpen={true}
      onClose={onClose}
      title={initialPack ? 'Edit Pack' : 'Create New Pack'}
      icon={<Palette className="w-5 h-5" />}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-3">
          <M3Button variant="text" onClick={onClose}>
            Cancel
          </M3Button>
          <M3Button variant="filled" onClick={handleSave} disabled={!name.trim()}>
            {initialPack ? 'Save Changes' : 'Create Pack'}
          </M3Button>
        </div>
      }
    >
      <div className="p-6 sm:p-8 space-y-6">
        <M3TextField
          label="Pack Name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Statistics Exam 2026"
        />

        <div>
          <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-3">
            Color Tag
          </span>
          <div className="flex gap-3">
            {COLORS.map((c) => {
              const selected = color === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-label={`Color ${c.label}`}
                  aria-pressed={selected}
                  onClick={() => setColor(c.id)}
                  className={`w-10 h-10 rounded-full transition-transform hover:scale-110 flex items-center justify-center text-white cursor-pointer m3-focus-ring ${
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

        <div>
          <span className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2.5">
            Auto-Delete Setting
          </span>
          <div className="flex flex-wrap gap-2">
            {DELETE_OPTIONS.map((opt) => (
              <M3Chip
                key={opt.label}
                selected={deleteOption === opt.value}
                onClick={() => setDeleteOption(opt.value)}
              >
                {opt.label}
              </M3Chip>
            ))}
          </div>
        </div>

        <AnimatePresence>
          {(deleteOption === 'custom' || deleteOption === 'exam') && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="pt-1">
                <label className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] block mb-2">
                  {deleteOption === 'exam' ? 'Exam Date' : 'Target Date'}
                </label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full px-4 py-3 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[14px] font-semibold text-sm text-[var(--md-sys-color-on-surface)] outline-none focus:border-[var(--md-sys-color-primary)]"
                />
                {deleteOption === 'exam' && (
                  <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-2">
                    Pack will be automatically deleted the day after this date.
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
