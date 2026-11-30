import { User } from 'firebase/auth';
import { motion } from 'motion/react';
import { LogOut, Play, Info, CheckCircle2, RotateCcw, Zap, Edit3 } from 'lucide-react';
import { QuizSet } from '../../types';
import { M3Button, M3Card, M3Slider } from '../m3/M3Primitives';

interface SelectionViewProps {
  sets: QuizSet[];
  onSelect: (s: QuizSet) => void;
  onQuickTest: (s: QuizSet) => void;
  onResetSet: (s: QuizSet) => void;
  onBack: () => void;
  onLogout: () => void;
  user: User | null;
  setSize: number;
  setSetSize: (n: number) => void;
  onEditPack?: () => void;
}

export default function SelectionView({
  sets,
  onSelect,
  onQuickTest,
  onResetSet,
  onLogout,
  user,
  setSize,
  setSetSize,
  onEditPack,
}: SelectionViewProps) {
  const totalQuestions = sets.reduce((acc, s) => acc + s.questions.length, 0);

  const fullSets = Math.floor(totalQuestions / setSize);
  const remainder = totalQuestions % setSize;
  const calcText =
    remainder === 0
      ? `${totalQuestions} ta savol ÷ ${setSize} = ${fullSets} ta to'liq bo'lim`
      : `${totalQuestions} ta savol ÷ ${setSize} = ${fullSets} ta bo'lim + ${remainder} ta savolli 1 bo'lim`;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-20 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="m3-display text-3xl sm:text-4xl text-[var(--md-sys-color-on-surface)]">
            Bo'limni tanlang
          </h2>
          <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] mt-1">
            Jami {totalQuestions} ta savol topildi.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {onEditPack && (
            <M3Button
              variant="outlined"
              size="md"
              onClick={onEditPack}
              icon={<Edit3 className="w-4 h-4" />}
            >
              Savollarni tahrirlash
            </M3Button>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={user ? 'Chiqish' : 'Sessiyani tozalash'}
            aria-label={user ? 'Chiqish' : 'Sessiyani tozalash'}
            className="w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-error-container)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Set Size Config Card */}
      <M3Card variant="elevated" className="p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1">
            <h3 className="m3-title text-lg text-[var(--md-sys-color-on-surface)]">
              Har bir bo'limda nechta savol bo'lsin?
            </h3>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
              {calcText}
            </p>
          </div>
          <div className="flex items-center gap-4 bg-[var(--md-sys-color-surface-container)] px-4 py-3 rounded-[16px] min-w-[210px]">
            <M3Slider
              min={10}
              max={50}
              value={setSize}
              onChange={setSetSize}
              ariaLabel="Har bir bo'limdagi savollar soni"
            />
            <span className="text-xl font-extrabold text-[var(--md-sys-color-primary)] min-w-[2.5rem] text-center tabular-nums">
              {setSize}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-3.5 p-4 rounded-[16px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
          <Info className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm leading-relaxed">
            <span className="font-bold">Ilmiy tavsiya:</span> Xotirada uzoq saqlash uchun har bir bo'limda 20 ta savol bo'lishi eng maqbul hisoblanadi.
          </p>
        </div>
      </M3Card>

      {/* Sets Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {sets.map((set) => {
          const masteredCount = set.questions.filter((q) => q.box === 3).length;
          const total = set.questions.length;
          const isMastered = masteredCount === total;
          const isNotStarted = masteredCount === 0 && set.questions.every((q) => q.wrongCount === 0);
          const pct = total > 0 ? Math.round((masteredCount / total) * 100) : 0;

          return (
            <M3Card
              key={set.id}
              variant="elevated"
              className={`p-6 sm:p-7 flex flex-col justify-between gap-6 ${
                isMastered ? 'ring-1 ring-[var(--md-sys-color-success)]/45' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full ${
                      isMastered
                        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                        : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    }`}
                  >
                    {set.id}-bo'lim
                  </span>
                  {isMastered && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-success)]">
                      <CheckCircle2 className="w-4 h-4" />
                      O'zlashtirildi
                    </span>
                  )}
                </div>

                <h3 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {total} ta savol
                </h3>

                <div className="mt-5">
                  <div className="flex justify-between text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-2 tabular-nums">
                    <span>
                      {isMastered
                        ? 'Maqsad bajarildi'
                        : isNotStarted
                          ? 'Boshlashga tayyor'
                          : 'Jarayon'}
                    </span>
                    <span>
                      {masteredCount}/{total} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      className="h-full rounded-full"
                      style={{
                        backgroundColor: isMastered
                          ? 'var(--md-sys-color-success)'
                          : 'var(--md-sys-color-primary)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap gap-2.5">
                  {!isMastered ? (
                    <M3Button
                      variant="filled"
                      size="md"
                      fullWidth
                      onClick={() => onSelect(set)}
                      icon={<Play className="w-4 h-4 fill-current" />}
                    >
                      {isNotStarted ? 'Boshlash' : 'Davom etish'}
                    </M3Button>
                  ) : (
                    <>
                      <M3Button
                        variant="filled"
                        size="md"
                        className="flex-1"
                        onClick={() => onResetSet(set)}
                        icon={<RotateCcw className="w-4 h-4" />}
                      >
                        Qayta ko'rish
                      </M3Button>
                      <M3Button
                        variant="tonal"
                        size="md"
                        className="flex-1"
                        onClick={() => onQuickTest(set)}
                        icon={<Zap className="w-4 h-4" />}
                      >
                        Tezkor test
                      </M3Button>
                    </>
                  )}
                </div>

                {isMastered && set.mastery && (
                  <p className="text-center text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                    Eng yaxshi natija: {set.mastery.bestRounds} raund
                  </p>
                )}
              </div>
            </M3Card>
          );
        })}
      </div>
    </div>
  );
}
