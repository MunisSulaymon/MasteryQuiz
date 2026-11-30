import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Layers, Plus, Save, CheckCircle2 } from 'lucide-react';
import { QuizPack } from '../../types';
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
      title="Packni tanlang"
      icon={<Layers className="w-5 h-5" />}
      zIndexClass="z-[120]"
      maxWidthClass="max-w-md"
    >
      <div className="p-6 sm:p-7">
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
                  To&apos;plamni tanlang
                </span>
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  <button
                    type="button"
                    onClick={() => setMode('create')}
                    className="w-full p-4 rounded-[18px] border-2 border-dashed border-[var(--md-sys-color-primary)]/40 hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary-container)]/35 text-[var(--md-sys-color-primary)] transition-all flex items-center justify-center gap-2 group cursor-pointer m3-focus-ring"
                  >
                    <Plus className="w-5 h-5 transition-transform group-hover:scale-110" />
                    <span className="font-semibold text-sm">— Yangi pack yaratish —</span>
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
                          {pack.questionCount} ta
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
                  Saqlash
                </M3Button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="create"
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              className="space-y-5"
            >
              <M3TextField
                label="Pack nomi"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Masalan: Anatomiya Imtihon"
              />

              <div>
                <span className="m3-label text-xs uppercase text-[var(--md-sys-color-on-surface-variant)] tracking-wider block mb-2">
                  Avtomatik o&apos;chirish
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Hech qachon', value: null },
                    { label: '30 kun', value: 30 },
                    { label: '60 kun', value: 60 },
                    { label: '90 kun', value: 90 },
                  ].map((opt) => (
                    <M3Chip
                      key={opt.label}
                      selected={autoDelete === opt.value}
                      onClick={() => setAutoDelete(opt.value)}
                    >
                      {opt.label}
                    </M3Chip>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <M3Button variant="outlined" onClick={() => setMode('select')} className="flex-1">
                  Orqaga
                </M3Button>
                <M3Button
                  variant="filled"
                  disabled={!newName.trim() || isSaving}
                  onClick={handleCreate}
                  icon={<Plus className="w-4 h-4" />}
                  className="flex-1"
                >
                  Yaratish
                </M3Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </M3Dialog>
  );
}
