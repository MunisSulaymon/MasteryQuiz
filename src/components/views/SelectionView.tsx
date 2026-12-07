import { useState } from 'react';
import { User } from 'firebase/auth';
import { LogOut, Play, Info, CheckCircle2, RotateCcw, Zap, Edit3, Sparkles } from 'lucide-react';
import { QuizSet } from '../../types';
import { M3Button, M3Card, M3Slider, M3Switch } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';

interface SelectionViewProps {
  sets: QuizSet[];
  onSelect: (s: QuizSet, pretestEnabled?: boolean) => void;
  onQuickTest: (s: QuizSet) => void;
  onResetSet: (s: QuizSet, pretestEnabled?: boolean) => void;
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
  const { t } = useLanguage();
  const [enablePretest, setEnablePretest] = useState(false);
  const totalQuestions = sets.reduce((acc, s) => acc + s.questions.length, 0);

  const fullSets = Math.floor(totalQuestions / setSize);
  const remainder = totalQuestions % setSize;
  const calcText =
    remainder === 0
      ? t('selection.calcFull', { total: totalQuestions, size: setSize, full: fullSets })
      : t('selection.calcPartial', {
          total: totalQuestions,
          size: setSize,
          full: fullSets,
          rem: remainder,
        });

  return (
    <div className="w-full max-w-4xl min-w-0 overflow-x-hidden mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-20 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="min-w-0 flex-1">
          <h2 className="m3-display text-3xl sm:text-4xl text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
            {t('selection.title')}
          </h2>
          <p className="m3-body text-sm sm:text-base text-[var(--md-sys-color-on-surface-variant)] mt-1 break-words wrap-anywhere">
            {t('selection.subtitle', { count: totalQuestions })}
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {onEditPack && (
            <M3Button
              variant="outlined"
              size="md"
              onClick={onEditPack}
              icon={<Edit3 className="w-4 h-4" />}
            >
              {t('selection.editPack')}
            </M3Button>
          )}
          <button
            type="button"
            onClick={onLogout}
            title={user ? t('common.signOut') : t('common.clearSession')}
            aria-label={user ? t('common.signOut') : t('common.clearSession')}
            className="w-11 h-11 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-error-container)] flex items-center justify-center transition-colors cursor-pointer m3-focus-ring shrink-0"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Set Size Config Card */}
      <M3Card variant="elevated" className="w-full min-w-0 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 min-w-0">
          <div className="space-y-1 min-w-0">
            <h3 className="m3-title text-lg text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
              {t('selection.setSizeQuestion')}
            </h3>
            <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] tabular-nums break-words wrap-anywhere">
              {calcText}
            </p>
          </div>
          <div className="flex items-center gap-4 bg-[var(--md-sys-color-surface-container)] px-4 py-3 rounded-[16px] w-full sm:w-auto sm:min-w-[210px] min-w-0">
            <M3Slider
              min={10}
              max={50}
              value={setSize}
              onChange={setSetSize}
              ariaLabel={t('selection.setSizeSliderAria')}
            />
            <span className="text-xl font-extrabold text-[var(--md-sys-color-primary)] min-w-[2.5rem] text-center tabular-nums shrink-0">
              {setSize}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-3.5 p-4 rounded-[16px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] min-w-0">
          <Info className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm leading-relaxed min-w-0 break-words wrap-anywhere">
            <span className="font-bold">{t('selection.scientificTipLabel')}</span>{' '}
            {t('selection.scientificTipBody')}
          </p>
        </div>

        {/* Warm-up Pretest Toggle */}
        <div className="flex items-center justify-between gap-4 p-4 rounded-[16px] bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/50 min-w-0">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0 mt-0.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-bold text-[var(--md-sys-color-on-surface)] break-words">
                {t('selection.pretestToggle')}
              </p>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                {t('selection.pretestDesc')}
              </p>
            </div>
          </div>
          <M3Switch
            checked={enablePretest}
            onChange={setEnablePretest}
            label={t('selection.pretestToggle')}
          />
        </div>
      </M3Card>

      {/* Sets Flex Layout */}
      <div className="flex flex-col xl:flex-row flex-wrap gap-4 w-full min-w-0 max-w-full">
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
              className={`w-full xl:w-[calc(50%-0.5rem)] min-w-0 max-w-full overflow-hidden p-5 sm:p-7 flex flex-col justify-between gap-6 ${
                isMastered ? 'ring-1 ring-[var(--md-sys-color-success)]/45' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 min-w-0">
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full break-words wrap-anywhere ${
                      isMastered
                        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                        : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    }`}
                  >
                    {t('selection.setBadge', { id: set.id })}
                  </span>
                  {isMastered && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--md-sys-color-success)]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      {t('selection.mastered')}
                    </span>
                  )}
                </div>

                <h3 className="m3-headline text-2xl text-[var(--md-sys-color-on-surface)] tabular-nums break-words wrap-anywhere">
                  {t('common.questionsCount', { count: total })}
                </h3>

                <div className="mt-5 min-w-0">
                  <div className="flex flex-wrap justify-between gap-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] mb-2 tabular-nums min-w-0">
                    <span className="break-words wrap-anywhere">
                      {isMastered
                        ? t('selection.goalMet')
                        : isNotStarted
                          ? t('selection.readyToStart')
                          : t('selection.inProgress')}
                    </span>
                    <span className="shrink-0">
                      {masteredCount}/{total} ({pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-[width] duration-300 ease-out"
                      style={{
                        width: `${pct}%`,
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
                      onClick={() => onSelect(set, enablePretest)}
                      icon={<Play className="w-4 h-4 fill-current" />}
                    >
                      {isNotStarted ? t('common.start') : t('selection.continue')}
                    </M3Button>
                  ) : (
                    <>
                      <M3Button
                        variant="filled"
                        size="md"
                        className="flex-1"
                        onClick={() => onResetSet(set, enablePretest)}
                        icon={<RotateCcw className="w-4 h-4" />}
                      >
                        {t('selection.reviewAgain')}
                      </M3Button>
                      <M3Button
                        variant="tonal"
                        size="md"
                        className="flex-1"
                        onClick={() => onQuickTest(set)}
                        icon={<Zap className="w-4 h-4" />}
                      >
                        {t('selection.quickTest')}
                      </M3Button>
                    </>
                  )}
                </div>

                {isMastered && set.mastery && (
                  <p className="text-center text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] tabular-nums break-words">
                    {t('selection.bestResult', { rounds: set.mastery.bestRounds })}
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
