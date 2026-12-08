import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Clock,
  Layers,
  Volume2,
  VolumeX,
  Smartphone,
  Trash2,
  RefreshCcw,
  Check,
  Target,
  Flame,
  Lightbulb,
  RefreshCw,
  Palette,
  Sun,
  Moon,
  Monitor,
  Globe,
  Brain,
  Bell,
  ShieldCheck,
  ShieldAlert,
  Minus,
  Plus,
  WifiOff,
} from 'lucide-react';
import {
  dataService,
  AppSettings,
  DailyProgress,
  ThemeColorSeed,
  triggerFeedback,
} from '../../services/dataService';
import {
  clampGpa,
  clampSubjectCount,
  evaluateFinancialShield,
  MAX_GPA,
  MAX_SUBJECTS,
  MIN_GPA,
  MIN_SUBJECTS,
} from '../../utils/scholarshipUtils';
import {
  fetchTelegramHabitProfile,
  syncHabitStateToTelegram,
} from '../../services/habitSyncService';
import { User } from 'firebase/auth';
import { useTheme, ThemeMode } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { STUDY_TIPS_BY_LANG } from '../../translations';
import { M3Button, M3Dialog, M3Snackbar, M3Switch } from '../m3/M3Primitives';
import { LanguageSwitcher } from '../m3/LanguageSwitcher';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onRefreshData?: () => void;
}

const SEED_OPTIONS: { id: ThemeColorSeed; label: string; swatch: string }[] = [
  { id: 'indigo', label: 'Indigo', swatch: '#4355b9' },
  { id: 'teal', label: 'Teal', swatch: '#006a60' },
  { id: 'violet', label: 'Violet', swatch: '#7c3aed' },
  { id: 'amber', label: 'Amber', swatch: '#b45309' },
];

const DAILY_TARGET_OPTIONS = [10, 20, 30, 50];
const REMINDER_TIME_PRESETS = ['07:00', '09:00', '12:00', '18:00', '20:00', '22:00'];

export default function SettingsModal({ isOpen, onClose, user, onRefreshData }: SettingsModalProps) {
  const { themeMode, setThemeMode, colorSeed, setColorSeed } = useTheme();
  const { language, t } = useLanguage();
  const [settings, setSettings] = useState<AppSettings>(() => dataService.getSettings());
  const [dailyProgress, setDailyProgress] = useState<DailyProgress>(() => dataService.getDailyProgress());
  const [storageStats, setStorageStats] = useState(() => dataService.getStorageStats());
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [gpaInput, setGpaInput] = useState<string>(() =>
    dataService.getSettings().currentGpa.toFixed(2)
  );

  const studyTips = STUDY_TIPS_BY_LANG[language];

  const themeOptions: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
    { id: 'system', label: t('settings.themeSystem'), icon: <Monitor className="w-3.5 h-3.5" /> },
    { id: 'light', label: t('settings.themeLight'), icon: <Sun className="w-3.5 h-3.5" /> },
    { id: 'dark', label: t('settings.themeDark'), icon: <Moon className="w-3.5 h-3.5" /> },
  ];

  useEffect(() => {
    if (isOpen) {
      const latest = dataService.getSettings();
      setSettings(latest);
      setGpaInput(latest.currentGpa.toFixed(2));
      setDailyProgress(dataService.getDailyProgress());
      setStorageStats(dataService.getStorageStats());
      fetchTelegramHabitProfile().then((profile) => {
        if (profile) {
          const refreshed = dataService.getSettings();
          setSettings(refreshed);
          setGpaInput(refreshed.currentGpa.toFixed(2));
        }
      });
    }
  }, [isOpen]);

  const handleUpdate = (updates: Partial<AppSettings>) => {
    triggerFeedback('click');
    const isReminderChange =
      typeof updates.dailyReminderEnabled === 'boolean' ||
      typeof updates.dailyReminderTime === 'string';
    const nextUpdates: Partial<AppSettings> = isReminderChange
      ? {
          ...updates,
          timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
          reminderSettingsUpdatedAt: Date.now(),
        }
      : updates;
    const updated = { ...settings, ...nextUpdates };
    setSettings(updated);
    dataService.updateSettings(nextUpdates);
    if (typeof updates.dailyQuestionTarget === 'number') {
      setDailyProgress(dataService.getDailyProgress());
    }
    if (isReminderChange) {
      dataService.saveUserReminderProfile(nextUpdates).catch(() => {});
      syncHabitStateToTelegram({ includeReminderSettings: true }).catch(() => {});
    }
  };

  const handleRotateTip = () => {
    triggerFeedback('click');
    setDailyProgress(dataService.rotateStudyTip(studyTips.length));
  };

  const handleTestSound = () => {
    triggerFeedback('success');
    showToast(t('settings.soundTested'));
  };

  const handleClearCache = () => {
    triggerFeedback('error');
    dataService.clearGuestCache();
    setSettings(dataService.getSettings());
    setDailyProgress(dataService.getDailyProgress());
    setStorageStats(dataService.getStorageStats());
    setShowClearConfirm(false);
    showToast(t('settings.cacheClearedToast'));
    if (onRefreshData) onRefreshData();
  };

  const dailyTarget = Math.max(1, settings.dailyQuestionTarget || 20);
  const progressPercent = Math.min(100, Math.round((dailyProgress.todayAnswered / dailyTarget) * 100));
  const isGoalMet = dailyProgress.todayAnswered >= dailyTarget;
  const currentTip = studyTips[dailyProgress.tipIndex % studyTips.length];

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  return (
    <>
      <M3Dialog
        isOpen={isOpen}
        onClose={onClose}
        variant="sheet"
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
        icon={<SettingsIcon className="w-5 h-5" />}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex justify-end">
            <M3Button variant="filled" onClick={onClose} className="w-full sm:w-auto">
              {t('common.done')}
            </M3Button>
          </div>
        }
      >
        <div className="p-4 sm:p-6 space-y-6 text-left w-full max-w-full min-w-0 overflow-x-hidden break-words">
          {/* Section: Language Selection */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Globe className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>{t('language.sectionTitle')}</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-3 border border-[var(--md-sys-color-outline-variant)]/50">
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                {t('language.description')}
              </p>
              <LanguageSwitcher variant="segmented" />
            </div>
          </div>

          {/* Section: Appearance & Material You Theme */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>{t('settings.themeSection')}</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-4 border border-[var(--md-sys-color-outline-variant)]/50">
              <div>
                <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] block mb-2">
                  {t('settings.themeMode')}
                </span>
                <div className="flex flex-wrap gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {themeOptions.map((opt) => {
                    const active = themeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          triggerFeedback('click');
                          setThemeMode(opt.id);
                        }}
                        aria-pressed={active}
                        className={`flex-1 min-w-[84px] py-2 px-2 text-xs font-semibold rounded-[10px] transition-all flex items-center justify-center gap-1.5 cursor-pointer m3-focus-ring ${
                          active
                            ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                            : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        {opt.icon}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] block mb-2">
                  {t('settings.colorPalette')}
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SEED_OPTIONS.map((seed) => {
                    const active = colorSeed === seed.id;
                    return (
                      <button
                        key={seed.id}
                        type="button"
                        onClick={() => {
                          triggerFeedback('click');
                          setColorSeed(seed.id);
                        }}
                        aria-pressed={active}
                        className={`py-2 px-3 rounded-[12px] text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer m3-focus-ring ${
                          active
                            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]'
                            : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]/60 hover:border-[var(--md-sys-color-outline)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15"
                          style={{ backgroundColor: seed.swatch }}
                        />
                        <span>{seed.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Section: Scholarship & Loan Shield Profile */}
          {(() => {
            const shieldEval = evaluateFinancialShield(settings.currentGpa);
            const statusText =
              shieldEval.tier === 'critical'
                ? t('shield.statusCritical')
                : shieldEval.tier === 'caution'
                  ? t('shield.statusCaution')
                  : t('shield.statusSafe');
            const statusColor =
              shieldEval.tier === 'critical'
                ? 'text-[var(--md-sys-color-error)]'
                : shieldEval.tier === 'caution'
                  ? 'text-[var(--md-sys-color-warning)]'
                  : 'text-[var(--md-sys-color-success)]';

            return (
              <div>
                <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
                  <span>{t('settings.shieldSection')}</span>
                </h3>

                <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-4 border border-[var(--md-sys-color-outline-variant)]/50">
                  {/* Current GPA (2.0 to 5.0) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="settings-gpa-range"
                        className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]"
                      >
                        {t('settings.currentGpaLabel')}
                      </label>
                      <span className={`text-xs font-bold tabular-nums inline-flex items-center gap-1 ${statusColor}`}>
                        {shieldEval.tier === 'safe' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        )}
                        {shieldEval.gpa.toFixed(2)} · {statusText}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        id="settings-gpa-range"
                        type="range"
                        min={MIN_GPA}
                        max={MAX_GPA}
                        step="0.01"
                        value={shieldEval.gpa}
                        onChange={(e) => {
                          const nextGpa = clampGpa(e.target.value, settings.currentGpa);
                          setGpaInput(nextGpa.toFixed(2));
                          handleUpdate({ currentGpa: nextGpa });
                        }}
                        className="flex-1 accent-[var(--md-sys-color-primary)] cursor-pointer"
                      />
                      <input
                        type="number"
                        aria-label={t('settings.currentGpaLabel')}
                        min={MIN_GPA}
                        max={MAX_GPA}
                        step="0.01"
                        value={gpaInput}
                        onChange={(e) => {
                          setGpaInput(e.target.value);
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed) && parsed >= MIN_GPA && parsed <= MAX_GPA) {
                            handleUpdate({ currentGpa: clampGpa(parsed) });
                          }
                        }}
                        onBlur={() => {
                          const clamped = clampGpa(gpaInput, settings.currentGpa);
                          setGpaInput(clamped.toFixed(2));
                          handleUpdate({ currentGpa: clamped });
                        }}
                        className="w-20 px-2.5 py-2 rounded-[12px] text-sm font-semibold tabular-nums bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] m3-focus-ring"
                      />
                    </div>
                  </div>

                  {/* Monthly Stipend Status (On/Off) */}
                  <div className="flex items-center justify-between border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                        {t('settings.stipendStatusLabel')}
                      </p>
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                        {t('settings.stipendStatusDesc')}
                      </p>
                    </div>
                    <M3Switch
                      checked={Boolean(settings.receivesStipend)}
                      onChange={(next) => handleUpdate({ receivesStipend: next })}
                      label={t('settings.stipendStatusLabel')}
                    />
                  </div>

                  {/* Number of Current Subjects */}
                  <div className="flex items-center justify-between border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 gap-3">
                    <div className="min-w-0">
                      <label
                        htmlFor="settings-subject-count"
                        className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] block"
                      >
                        {t('settings.subjectCountLabel')}
                      </label>
                      <span className="text-xs text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                        {t('settings.subjectCountUnit', { count: settings.subjectCount })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        aria-label="-"
                        onClick={() =>
                          handleUpdate({
                            subjectCount: clampSubjectCount(settings.subjectCount - 1),
                          })
                        }
                        className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer m3-focus-ring"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        id="settings-subject-count"
                        type="number"
                        min={MIN_SUBJECTS}
                        max={MAX_SUBJECTS}
                        value={settings.subjectCount}
                        onChange={(e) =>
                          handleUpdate({
                            subjectCount: clampSubjectCount(e.target.value, settings.subjectCount),
                          })
                        }
                        className="w-14 h-10 text-center rounded-[12px] text-sm font-semibold tabular-nums bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] m3-focus-ring"
                      />
                      <button
                        type="button"
                        aria-label="+"
                        onClick={() =>
                          handleUpdate({
                            subjectCount: clampSubjectCount(settings.subjectCount + 1),
                          })
                        }
                        className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] flex items-center justify-center hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer m3-focus-ring"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Section: Study & Quiz Configuration */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>{t('settings.studySection')}</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-4 border border-[var(--md-sys-color-outline-variant)]/50">
              {/* Question Timer */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    {t('settings.questionTimer')}
                  </span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {settings.questionTimer === 0
                      ? t('settings.unlimited')
                      : t('settings.seconds', { count: settings.questionTimer })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {[
                    { label: t('settings.secondsShort', { count: 15 }), value: 15 },
                    { label: t('settings.secondsShort', { count: 20 }), value: 20 },
                    { label: t('settings.secondsShort', { count: 30 }), value: 30 },
                    { label: t('settings.off'), value: 0 },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleUpdate({ questionTimer: item.value })}
                      className={`flex-1 min-w-[68px] py-2 px-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                        settings.questionTimer === item.value
                          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Set Size */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    {t('settings.defaultSetSize')}
                  </span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {t('common.questionsCount', { count: settings.defaultSetSize })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {[10, 20, 25, 30].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => handleUpdate({ defaultSetSize: size })}
                      className={`flex-1 min-w-[68px] py-2 px-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                        settings.defaultSetSize === size
                          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      {t('common.countUnit', { count: size })}
                    </button>
                  ))}
                </div>
              </div>

              {/* Exam Time Limit */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    {t('settings.examTime')}
                  </span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {t('settings.minutes', { count: settings.examTimeMinutes })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {[20, 25, 30].map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => handleUpdate({ examTimeMinutes: minutes })}
                      className={`flex-1 min-w-[84px] py-2 px-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                        settings.examTimeMinutes === minutes
                          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      {t('settings.minutesShort', { count: minutes })}
                    </button>
                  ))}
                </div>
              </div>

              {/* Metacognitive Mode (Confidence Grading) */}
              <div className="flex items-center justify-between py-1 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 mt-0.5 ${
                      settings.enableConfidenceGrading
                        ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    <Brain className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] break-words">
                      {t('settings.confidenceGrading')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                      {t('settings.confidenceGradingDesc')}
                    </p>
                  </div>
                </div>
                <M3Switch
                  checked={Boolean(settings.enableConfidenceGrading)}
                  onChange={(next) => handleUpdate({ enableConfidenceGrading: next })}
                  label={t('settings.confidenceGrading')}
                />
              </div>
            </div>
          </div>

          {/* Section: Audio & Haptics */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--md-sys-color-secondary)]" />
              <span>{t('settings.audioSection')}</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-3 border border-[var(--md-sys-color-outline-variant)]/50">
              {/* Sound Toggle */}
              <div className="flex items-center justify-between py-1 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                      settings.soundEnabled
                        ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                      {t('settings.soundEffects')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {t('settings.soundDesc')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {settings.soundEnabled && (
                    <button
                      type="button"
                      onClick={handleTestSound}
                      className="px-2.5 py-1 text-xs font-semibold text-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/60 hover:bg-[var(--md-sys-color-primary-container)] rounded-full transition-colors cursor-pointer m3-focus-ring"
                    >
                      {t('settings.testSound')}
                    </button>
                  )}
                  <M3Switch
                    checked={settings.soundEnabled}
                    onChange={(next) => handleUpdate({ soundEnabled: next })}
                    label={t('settings.soundEffects')}
                  />
                </div>
              </div>

              {/* Haptic Toggle */}
              <div className="flex items-center justify-between py-1 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                      settings.hapticsEnabled
                        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                      {t('settings.haptics')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {t('settings.hapticsDesc')}
                    </p>
                  </div>
                </div>
                <M3Switch
                  checked={settings.hapticsEnabled}
                  onChange={(nextVal) => {
                    handleUpdate({ hapticsEnabled: nextVal });
                    if (nextVal) triggerFeedback('success');
                  }}
                  label={t('settings.hapticsAria')}
                />
              </div>
            </div>
          </div>

          {/* Section: Storage & Cache */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--md-sys-color-warning)]" />
              <span>{t('settings.storageSection')}</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-3 border border-[var(--md-sys-color-outline-variant)]/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {t('settings.localPacks')}
                </span>
                <span className="font-mono font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {t('common.packsCount', { count: storageStats.totalPacks })}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {t('settings.savedQuestions')}
                </span>
                <span className="font-mono font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {t('common.questionsCount', { count: storageStats.totalQuestions })}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  {t('settings.cloudStatus')}
                </span>
                <span
                  className={`font-semibold ${
                    user ? 'text-[var(--md-sys-color-success)]' : 'text-[var(--md-sys-color-warning)]'
                  }`}
                >
                  {user
                    ? t('settings.connected', { name: user.email?.split('@')[0] || '' })
                    : t('settings.offlineOnly')}
                </span>
              </div>

              {/* Sessiya Survival Mode Toggle */}
              <div className="flex items-center justify-between py-1 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 gap-3">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 mt-0.5 ${
                      settings.sessiyaSurvivalMode
                        ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                        : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                    }`}
                  >
                    <WifiOff className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] break-words">
                      {t('settings.sessiyaSurvival')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                      {t('settings.sessiyaSurvivalDesc')}
                    </p>
                  </div>
                </div>
                <M3Switch
                  checked={Boolean(settings.sessiyaSurvivalMode)}
                  onChange={(next) => handleUpdate({ sessiyaSurvivalMode: next })}
                  label={t('settings.sessiyaSurvival')}
                />
              </div>

              <div className="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40 flex gap-2">
                <M3Button
                  variant="outlined"
                  size="sm"
                  onClick={() => setShowClearConfirm(true)}
                  icon={<Trash2 className="w-4 h-4 text-[var(--md-sys-color-error)]" />}
                  className="flex-1 text-[var(--md-sys-color-error)] border-[var(--md-sys-color-error)]/40"
                >
                  {t('settings.clearCache')}
                </M3Button>
                {user && (
                  <M3Button
                    variant="tonal"
                    size="sm"
                    onClick={async () => {
                      triggerFeedback('click');
                      const ok = await dataService.syncToCloud();
                      if (ok) showToast(t('settings.syncedToast'));
                    }}
                    icon={<RefreshCcw className="w-4 h-4" />}
                    className="flex-1"
                  >
                    {t('settings.syncNow')}
                  </M3Button>
                )}
              </div>
            </div>
          </div>

          {/* Section: Daily Study Goal */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>{t('settings.dailyGoalSection')}</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-4 border border-[var(--md-sys-color-outline-variant)]/50">
              {/* Target Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    {t('settings.dailyTarget')}
                  </span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {t('settings.perDay', { count: dailyTarget })}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {DAILY_TARGET_OPTIONS.map((targetOpt) => {
                    const active = dailyTarget === targetOpt;
                    return (
                      <button
                        key={targetOpt}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleUpdate({ dailyQuestionTarget: targetOpt })}
                        className={`flex-1 min-w-[68px] py-2 px-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                          active
                            ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                            : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        {t('common.countUnit', { count: targetOpt })}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Streak & Today's Progress KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full min-w-0">
                <div className="p-3.5 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]/45 flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[12px] bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 break-words">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                      {t('settings.currentStreak')}
                    </p>
                    <p className="text-sm font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                      {t('settings.daysCount', { count: dailyProgress.streakDays })}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-[16px] bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)]/45 flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                      isGoalMet
                        ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]'
                        : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 break-words">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                      {t('settings.todayResult')}
                    </p>
                    <p className="text-sm font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                      {dailyProgress.todayAnswered} / {dailyTarget}
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed px-0.5">
                {t('settings.streakSubtext')}
              </p>

              {/* Linear Progress Indicator */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--md-sys-color-on-surface-variant)]">
                    {isGoalMet ? t('settings.goalMet') : t('settings.goalProgress')}
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      isGoalMet ? 'text-[var(--md-sys-color-success)]' : 'text-[var(--md-sys-color-primary)]'
                    }`}
                  >
                    {progressPercent}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-[var(--md-sys-color-surface-container-highest)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isGoalMet ? 'bg-[var(--md-sys-color-success)]' : 'bg-[var(--md-sys-color-primary)]'
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Rotating Study Tip */}
              <div className="p-3.5 rounded-[16px] bg-[var(--md-sys-color-secondary-container)]/55 border border-[var(--md-sys-color-outline-variant)]/45 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0 mt-0.5">
                    <Lightbulb className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="m3-label text-[11px] uppercase tracking-wider text-[var(--md-sys-color-on-secondary-container)]">
                      {t('settings.dailyTip')}
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface)] leading-relaxed mt-0.5">
                      {currentTip}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRotateTip}
                  aria-label={t('settings.nextTip')}
                  title={t('settings.nextTip')}
                  className="w-8 h-8 rounded-full hover:bg-[var(--md-sys-color-surface-container-lowest)]/70 flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] transition-colors shrink-0 cursor-pointer m3-focus-ring"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Daily Telegram Spaced-Repetition Reminder */}
              <div className="pt-3 border-t border-[var(--md-sys-color-outline-variant)]/40 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 mt-0.5 ${
                        settings.dailyReminderEnabled
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                      }`}
                    >
                      <Bell className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] break-words">
                        {t('settings.dailyReminder')}
                      </p>
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words">
                        {t('settings.dailyReminderDesc')}
                      </p>
                    </div>
                  </div>
                  <M3Switch
                    checked={Boolean(settings.dailyReminderEnabled)}
                    onChange={(next) => handleUpdate({ dailyReminderEnabled: next })}
                    label={t('settings.dailyReminder')}
                  />
                </div>

                {settings.dailyReminderEnabled && (
                  <div className="space-y-2 pl-0 sm:pl-12">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                        {t('settings.reminderTime')}
                      </span>
                      <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                        {settings.dailyReminderTime || '09:00'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                      {REMINDER_TIME_PRESETS.map((slot) => {
                        const active = (settings.dailyReminderTime || '09:00') === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleUpdate({ dailyReminderTime: slot })}
                            className={`flex-1 min-w-[54px] py-1.5 px-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                              active
                                ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <label
                        htmlFor="daily-reminder-custom-time"
                        className="text-xs text-[var(--md-sys-color-on-surface-variant)]"
                      >
                        {t('settings.reminderCustomTime')}
                      </label>
                      <input
                        id="daily-reminder-custom-time"
                        type="time"
                        value={settings.dailyReminderTime || '09:00'}
                        onChange={(e) => {
                          if (e.target.value) {
                            handleUpdate({ dailyReminderTime: e.target.value });
                          }
                        }}
                        className="px-2.5 py-1 rounded-[10px] text-xs font-semibold tabular-nums bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] m3-focus-ring"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Section: Platform Info */}
          <div className="p-4 bg-[var(--md-sys-color-primary-container)]/50 rounded-[20px] border border-[var(--md-sys-color-primary)]/25 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--md-sys-color-on-primary-container)] uppercase tracking-wider">
                MasteryQuiz Web &amp; Mini App
              </span>
              <span className="font-mono font-bold text-[var(--md-sys-color-primary)]">v2.4.0</span>
            </div>
            <p className="text-[var(--md-sys-color-on-primary-container)]/85 leading-relaxed">
              {t('settings.platformDesc')}
            </p>
          </div>
        </div>
      </M3Dialog>

      {/* Confirmation Dialog for Cache Clear */}
      <M3Dialog
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        title={t('settings.clearConfirmTitle')}
        zIndexClass="z-[100020]"
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex justify-end gap-2">
            <M3Button variant="text" size="sm" onClick={() => setShowClearConfirm(false)}>
              {t('common.cancel')}
            </M3Button>
            <M3Button variant="destructive" size="sm" onClick={handleClearCache}>
              {t('settings.clearConfirmBtn')}
            </M3Button>
          </div>
        }
      >
        <div className="p-6">
          <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
            {t('settings.clearConfirmMsg')}
          </p>
        </div>
      </M3Dialog>

      {/* In-Modal Toast */}
      <M3Snackbar
        message={toastMessage}
        tone="success"
        icon={<Check className="w-4 h-4" />}
        className="z-[100050]"
      />
    </>
  );
}
