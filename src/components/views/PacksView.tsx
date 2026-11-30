import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  LogOut,
  Plus,
  Folder,
  Clock,
  Calendar,
  AlertTriangle,
  Trash2,
  MoreVertical,
  Edit2,
  Target,
  Sparkles,
  Trash,
  Send,
} from 'lucide-react';
import { QuizPack } from '../../types';
import { useState, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { sharePackToTelegram } from '../../services/telegramService';
import { M3Button, M3Card, M3FAB } from '../m3/M3Primitives';

interface PacksViewProps {
  packs: QuizPack[];
  onSelect: (p: QuizPack) => void;
  onCreate: () => void;
  onEdit: (p: QuizPack) => void;
  onDelete: (p: QuizPack) => void;
  onLogout: () => void;
  user: User | null;
  onExtend: (p: QuizPack) => void;
}

const ACCENT_HEX: Record<string, string> = {
  indigo: '#4f46e5',
  emerald: '#059669',
  rose: '#e11d48',
  amber: '#d97706',
  violet: '#7c3aed',
  blue: '#2563eb',
};

export default function PacksView({
  packs,
  onSelect,
  onCreate,
  onEdit,
  onDelete,
  onLogout,
  user,
  onExtend,
}: PacksViewProps) {
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const weakId = searchParams.get('weak');
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  const weakPack = useMemo(() => packs.find((p) => p.id === weakId), [packs, weakId]);

  const getDeleteWarning = (deleteAt: number | null) => {
    if (!deleteAt) return null;
    const now = Date.now();
    const diff = deleteAt - now;
    const days = Math.ceil(diff / (1000 * 60 * 60 * 24));

    if (days <= 0) return { type: 'today', label: 'Bugun ochiriladi' };
    if (days === 1) return { type: 'tomorrow', label: 'Ertaga ochiriladi' };
    if (days <= 3) return { type: 'critical', label: `${days} kun qoldi` };
    if (days <= 7) return { type: 'warning', label: `${days} kun qoldi` };
    return null;
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-28">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
        <div>
          <h2 className="m3-display text-3xl sm:text-4xl text-[var(--md-sys-color-on-surface)]">
            Mening to'plamlarim
          </h2>
          <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] mt-1">
            To'plamlarni fanlar va imtihon sanalari bo'yicha tartiblang.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <M3Button
            variant="filled"
            size="md"
            onClick={onCreate}
            icon={<Plus className="w-4 h-4" />}
            className="hidden sm:inline-flex"
          >
            Yangi to'plam
          </M3Button>
          <button
            type="button"
            onClick={onLogout}
            aria-label={user ? 'Hisobdan chiqish' : 'Sessiyani tozalash'}
            title={user ? 'Chiqish' : 'Sessiyani tozalash'}
            className="w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-error-container)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Weak Pack Highlight */}
      <AnimatePresence>
        {weakPack && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="mb-8 rounded-[24px] bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 border border-[var(--md-sys-color-outline-variant)]/45"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-tertiary)] flex items-center justify-center shrink-0">
                <Target className="w-6 h-6" />
              </div>
              <div>
                <h3 className="m3-title text-lg">{weakPack.name}</h3>
                <p className="text-sm opacity-90">
                  {weakPack.questionCount} ta savol · Yakuniy nazorat tahlilidan
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <M3Button
                variant="outlined"
                size="md"
                onClick={() => onDelete(weakPack)}
                icon={<Trash className="w-4 h-4" />}
              >
                O'chirish
              </M3Button>
              <M3Button
                variant="filled"
                size="md"
                onClick={() => onSelect(weakPack)}
                icon={<Sparkles className="w-4 h-4" />}
              >
                Boshlash
              </M3Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {packs.length === 0 ? (
          <M3Card
            variant="outlined"
            className="col-span-full py-16 px-6 flex flex-col items-center justify-center text-center"
          >
            <div className="w-20 h-20 rounded-[24px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center mb-5">
              <Folder className="w-10 h-10" />
            </div>
            <h3 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] mb-2">
              MasteryQuiz'ga xush kelibsiz!
            </h3>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] max-w-sm leading-relaxed mb-7">
              Birinchi to'plamingizni yarating. Fanlar va imtihon sanalari bo'yicha to'plamlarni tartiblang.
            </p>
            <M3Button
              variant="filled"
              size="lg"
              onClick={onCreate}
              icon={<Plus className="w-5 h-5" />}
            >
              Boshlash
            </M3Button>
          </M3Card>
        ) : (
          packs.map((pack) => {
            const warning = getDeleteWarning(pack.deleteAt);
            const isDeletingToday = warning?.type === 'today';
            const accentColor = ACCENT_HEX[pack.color] || 'var(--md-sys-color-primary)';

            return (
              <M3Card
                key={pack.id}
                variant="elevated"
                className={`relative overflow-hidden flex flex-col justify-between group hover:shadow-[var(--md-sys-elevation-2)] ${
                  pack.isWeakPack ? 'ring-2 ring-[var(--md-sys-color-warning)]' : ''
                }`}
              >
                {/* Frosted Glass Scheduled Deletion Overlay */}
                <AnimatePresence>
                  {isDeletingToday && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 z-20 m3-glass-elevated flex flex-col items-center justify-center p-6 text-center"
                    >
                      <div className="w-12 h-12 rounded-[16px] bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] flex items-center justify-center mb-3">
                        <AlertTriangle className="w-6 h-6" />
                      </div>
                      <h4 className="m3-title text-base text-[var(--md-sys-color-on-surface)] mb-1">
                        O'chirish rejalashtirilgan
                      </h4>
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mb-5">
                        Ushbu to'plam bugun o'chirilishi kerak. Muddatini 30 kunga uzaytirasizmi?
                      </p>
                      <div className="flex flex-col gap-2.5 w-full">
                        <M3Button variant="filled" size="sm" fullWidth onClick={() => onExtend(pack)}>
                          30 kunga uzaytirish
                        </M3Button>
                        <M3Button variant="destructive" size="sm" fullWidth onClick={() => onDelete(pack)}>
                          Hozir o'chirish
                        </M3Button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Accent Bar */}
                <div className="h-2 w-full" style={{ backgroundColor: accentColor }} />

                <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="min-w-0 flex-1">
                        {(warning || pack.deleteAt) && (
                          <div
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold mb-1.5 ${
                              warning?.type === 'today' || warning?.type === 'critical'
                                ? 'text-[var(--md-sys-color-error)]'
                                : warning?.type === 'warning'
                                  ? 'text-[var(--md-sys-color-warning)]'
                                  : 'text-[var(--md-sys-color-on-surface-variant)]'
                            }`}
                          >
                            {warning?.type === 'today' ? (
                              <AlertTriangle className="w-3.5 h-3.5" />
                            ) : (
                              <Calendar className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {warning
                                ? warning.label
                                : `${Math.ceil((pack.deleteAt! - Date.now()) / (1000 * 60 * 60 * 24))} kun qoldi`}
                            </span>
                          </div>
                        )}
                        <h3 className="m3-title text-lg text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)] transition-colors break-words">
                          {pack.name}
                        </h3>
                      </div>

                      <div className="relative shrink-0">
                        <button
                          type="button"
                          aria-label="To'plam amallari"
                          aria-expanded={activeMenu === pack.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveMenu(activeMenu === pack.id ? null : pack.id);
                          }}
                          className="w-10 h-10 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
                        >
                          <MoreVertical className="w-5 h-5" />
                        </button>

                        <AnimatePresence>
                          {activeMenu === pack.id && (
                            <>
                              <div
                                className="fixed inset-0 z-30"
                                onClick={() => setActiveMenu(null)}
                              />
                              <motion.div
                                initial={{ opacity: 0, scale: 0.95, y: -6 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.95, y: -6 }}
                                className="absolute right-0 top-full mt-1.5 w-52 m3-glass-elevated rounded-[18px] z-40 overflow-hidden py-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    sharePackToTelegram(pack);
                                    setActiveMenu(null);
                                  }}
                                  className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container)] transition-colors cursor-pointer"
                                >
                                  <Send className="w-4 h-4" />
                                  Telegramda ulashish
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onEdit(pack);
                                    setActiveMenu(null);
                                  }}
                                  className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)] transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-4 h-4" />
                                  Tahrirlash
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDelete(pack);
                                    setActiveMenu(null);
                                  }}
                                  className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/40 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  O'chirish
                                </button>
                              </motion.div>
                            </>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    <div className="space-y-3 mt-4">
                      <div className="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          Oxirgi mashq: {new Date(pack.lastStudied).toLocaleDateString()} · {pack.questionCount} savol
                        </span>
                      </div>
                      <div className="w-full h-2 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: pack.questionCount > 0 ? '100%' : '0%',
                            backgroundColor: accentColor,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <M3Button
                      variant="filled"
                      size="md"
                      className="flex-1"
                      onClick={() => onSelect(pack)}
                    >
                      Ochish
                    </M3Button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        sharePackToTelegram(pack);
                      }}
                      title="Telegram guruhiga ulashish"
                      aria-label="Telegramda ulashish"
                      className="w-11 h-11 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] hover:brightness-95 transition-all active:scale-95 flex items-center justify-center shrink-0 cursor-pointer m3-focus-ring"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </M3Card>
            );
          })
        )}
      </div>

      {/* Mobile Frosted Glass M3 FAB */}
      <div className="sm:hidden fixed right-4 bottom-20 z-40">
        <M3FAB icon={<Plus className="w-5 h-5" />} label="Yangi" onClick={onCreate} />
      </div>
    </div>
  );
}
