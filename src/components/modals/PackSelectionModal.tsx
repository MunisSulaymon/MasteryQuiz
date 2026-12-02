import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, Plus, Save, CheckCircle2 } from 'lucide-react';
import { QuizPack } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import { M3Button, M3Chip, M3Dialog, M3TextField } from '../m3/M3Primitives';

interface PackSelectionModalProps {
  packs: QuizPack[];
  onSelect: (packId: string) => void;
  onCreateAndSelect: (name: string, autoDeleteDays: number | null) => Promise<void>;
  onClose: () => void;
  isSaving?: boolean;
}

const PACK_DOT_HEX: Record<string, string> = {
  indigo: '#6366f1',
  emerald: '#10b981',
  blue: '#3b82f6',
  violet: '#8b5cf6',
  rose: '#f43f5e',
  amber: '#f59e0b',
  teal: '#14b8a6',
};

export default function PackSelectionModal({
  packs,
  onSelect,
  onCreateAndSelect,
  onClose,
  isSaving = false,
}: PackSelectionModalProps) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'select' | 'create'>('select');
  const [selectedId, setSelectedId] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [autoDelete, setAutoDelete] = useState<number | null>(null);

  const handleCreate = async () => {
    if (!newName.trim()) return;
    await onCreateAndSelect(newName, autoDelete);
  };

  return (
    <M3Dialog
      isOpen={true}
      onClose={onClose}
      title={t('modals.packSelectTitle')}
      icon={<Layers className="w-5 h-5" />}
      zIndexClass="z-[120]"
      maxWidthClass="max-w-md"
    >
      <div className="w-full max-w-full min-w-0 overflow-x-hidden box-border px-[max(1rem,var(--tg-safe-left,env(safe-area-inset-left,0px)))] pr-[max(1rem,var(--tg-safe-right,env(safe-area-inset-right,0px)))] py-5 sm:p-7">
        <AnimatePresence mode="wait">
          {mode === 'select' ? (
            <motion.div
              key="select"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              className="space-y-4"
            >
              <div className="space-y-2">
                <span className="m3-label text-xs uppercase text-[var(--md-sys-color-on-surface-variant)] tracking-wider block mb-2">
                  {t('modals.packSelectLabel')}
                </span>
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  <button
                    type="button"
                    onClick={() => setMode('create')}
                    className="w-full p-4 rounded-[18px] border-2 border-dashed border-[var(--md-sys-color-primary)]/40 hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/35 text-[var(--md-sys-color-primary)] transition-all flex items-center justify-center gap-2 group cursor-pointer m3-focus-ring"
                  >
                    <Plus className="w-5 h-5 transition-transform group-hover:scale-110" />
                    <span className="font-semibold text-sm">{t('modals.packSelectCreateOption')}</span>
                  </button>

                  {packs.map((pack) => {
                    const selected = selectedId === pack.id;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => setSelectedId(pack.id)}
                        className={`w-full p-4 rounded-[18px] border text-left transition-all flex items-center justify-between cursor-pointer m3-focus-ring ${
                          selected
                            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/50'
                            : 'border-[var(--md-sys-color-outline-variant)]/50 hover:border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-low)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: PACK_DOT_HEX[pack.color] || PACK_DOT_HEX.indigo }}
                          />
                          <span
                            className={`text-sm font-semibold truncate ${
                              selected
                                ? 'text-[var(--md-sys-color-on-primary-container)]'
                                : 'text-[var(--md-sys-color-on-surface)]'
                            }`}
                          >
                            {pack.name}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums shrink-0 ml-2">
                          {t('common.countUnit', { count: pack.questionCount })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2">
                <M3Button
                  variant="filled"
                  size="lg"
                  fullWidth
                  disabled={!selectedId || isSaving}
                  onClick={() => onSelect(selectedId)}
                  icon={isSaving ? <Save className="w-5 h-5 animate-pulse" /> : <CheckCircle2 className="w-5 h-5" />}
                >
                  {t('common.save')}
                </M3Button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="create"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="w-full max-w-full min-w-0 space-y-5"
            >
              <M3TextField
                label={t('modals.packNameLabel')}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('modals.packSelectExamplePlaceholder')}
              />

              <div className="w-full max-w-full min-w-0">
                <span className="m3-label text-xs uppercase text-[var(--md-sys-color-on-surface-variant)] tracking-wider block mb-2">
                  {t('modals.packAutoDelete')}
                </span>
                <div className="w-full max-w-full min-w-0 overflow-x-auto no-scrollbar py-0.5 px-0.5">
                  <div className="flex flex-wrap gap-2 w-full max-w-full min-w-0">
                    {[
                      { label: t('modals.packNeverDelete'), value: null },
                      { label: t('modals.packDays', { days: 30 }), value: 30 },
                      { label: t('modals.packDays', { days: 60 }), value: 60 },
                      { label: t('modals.packDays', { days: 90 }), value: 90 },
                    ].map((opt) => (
                      <M3Chip
                        key={String(opt.value)}
                        selected={autoDelete === opt.value}
                        onClick={() => setAutoDelete(opt.value)}
                        className="max-w-full"
                      >
                        {opt.label}
                      </M3Chip>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <M3Button variant="outlined" onClick={() => setMode('select')} className="flex-1">
                  {t('common.backShort')}
                </M3Button>
                <M3Button
                  variant="filled"
                  disabled={!newName.trim() || isSaving}
                  onClick={handleCreate}
                  icon={<Plus className="w-4 h-4" />}
                  className="flex-1"
                >
                  {t('common.create')}
                </M3Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </M3Dialog>
  );
}
