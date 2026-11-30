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
  ExternalLink,
  Palette,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { dataService, AppSettings, ThemeColorSeed, triggerFeedback } from '../../services/dataService';
import { User } from 'firebase/auth';
import { useTheme, ThemeMode } from '../../context/ThemeContext';
import { M3Button, M3Dialog, M3Snackbar, M3Switch } from '../m3/M3Primitives';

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

const THEME_OPTIONS: { id: ThemeMode; label: string; icon: React.ReactNode }[] = [
  { id: 'system', label: 'Tizim', icon: <Monitor className="w-3.5 h-3.5" /> },
  { id: 'light', label: "Yorug'", icon: <Sun className="w-3.5 h-3.5" /> },
  { id: 'dark', label: "Qorong'i", icon: <Moon className="w-3.5 h-3.5" /> },
];

export default function SettingsModal({ isOpen, onClose, user, onRefreshData }: SettingsModalProps) {
  const { themeMode, setThemeMode, colorSeed, setColorSeed } = useTheme();
  const [settings, setSettings] = useState<AppSettings>(() => dataService.getSettings());
  const [storageStats, setStorageStats] = useState(() => dataService.getStorageStats());
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [telegramBotUsername, setTelegramBotUsername] = useState('MasteryQuizBot');
  const [botActive, setBotActive] = useState(false);
  const [botConfigured, setBotConfigured] = useState(false);
  const [botError, setBotError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSettings(dataService.getSettings());
      setStorageStats(dataService.getStorageStats());

      fetch('/api/telegram/status')
        .then((r) => r.json())
        .then((data) => {
          if (data?.username) {
            const cleanUsername = String(data.username)
              .trim()
              .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
              .replace(/^@+/, '')
              .split(/[/?#]/)[0];
            if (cleanUsername) setTelegramBotUsername(cleanUsername);
          }
          setBotActive(Boolean(data?.active));
          setBotConfigured(Boolean(data?.configured));
          setBotError(data?.error ? String(data.error) : null);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  const handleUpdate = (updates: Partial<AppSettings>) => {
    triggerFeedback('click');
    const updated = { ...settings, ...updates };
    setSettings(updated);
    dataService.updateSettings(updates);
  };

  const handleTestSound = () => {
    triggerFeedback('success');
    showToast('Ovoz effekti chalindi!');
  };

  const handleClearCache = () => {
    triggerFeedback('error');
    dataService.clearGuestCache();
    setStorageStats(dataService.getStorageStats());
    setShowClearConfirm(false);
    showToast('Kesh muvaffaqiyatli tozalandi');
    if (onRefreshData) onRefreshData();
  };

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
        title="Sozlamalar"
        subtitle="Ilova va o'qish parametrlarini sozlang"
        icon={<SettingsIcon className="w-5 h-5" />}
        maxWidthClass="max-w-lg"
        footer={
          <div className="flex justify-end">
            <M3Button variant="filled" onClick={onClose} className="w-full sm:w-auto">
              Tayyor
            </M3Button>
          </div>
        }
      >
        <div className="p-6 space-y-6 text-left">
          {/* Section: Appearance & Material You Theme */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>Tema va Rang (Material You)</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-4 border border-[var(--md-sys-color-outline-variant)]/50">
              <div>
                <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] block mb-2">
                  Ko&apos;rinish rejimi
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {THEME_OPTIONS.map((opt) => {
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
                        className={`py-2 px-2 text-xs font-semibold rounded-[10px] transition-all flex items-center justify-center gap-1.5 cursor-pointer m3-focus-ring ${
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
                  Asosiy rang palitrasi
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

          {/* Section: Study & Quiz Configuration */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>O&apos;rganish &amp; Test vaqti</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-4 border border-[var(--md-sys-color-outline-variant)]/50">
              {/* Question Timer */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">Savol taymeri</span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {settings.questionTimer === 0 ? 'Cheklovsiz' : `${settings.questionTimer} soniya`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {[
                    { label: '15s', value: 15 },
                    { label: '20s', value: 20 },
                    { label: '30s', value: 30 },
                    { label: "O'chiq", value: 0 },
                  ].map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => handleUpdate({ questionTimer: item.value })}
                      className={`py-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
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
                    Standart to&apos;plam hajmi
                  </span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {settings.defaultSetSize} ta savol
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {[10, 20, 25, 30].map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => handleUpdate({ defaultSetSize: size })}
                      className={`py-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                        settings.defaultSetSize === size
                          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      {size} ta
                    </button>
                  ))}
                </div>
              </div>

              {/* Exam Time Limit */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">HEMIS Sinov vaqti</span>
                  <span className="text-xs font-bold text-[var(--md-sys-color-primary)] tabular-nums">
                    {settings.examTimeMinutes} daqiqa
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[var(--md-sys-color-surface-container)] rounded-[14px]">
                  {[20, 25, 30].map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => handleUpdate({ examTimeMinutes: minutes })}
                      className={`py-2 text-xs font-semibold rounded-[10px] transition-all cursor-pointer m3-focus-ring tabular-nums ${
                        settings.examTimeMinutes === minutes
                          ? 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-1)]'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                    >
                      {minutes} daq
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Section: Audio & Haptics */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[var(--md-sys-color-secondary)]" />
              <span>Ovoz &amp; Taktil effektlar</span>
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
                    <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">Ovoz effektlari</p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      To&apos;g&apos;ri va xato javoblarda tovush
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
                      Sinash
                    </button>
                  )}
                  <M3Switch
                    checked={settings.soundEnabled}
                    onChange={(next) => handleUpdate({ soundEnabled: next })}
                    label="Ovoz effektlari"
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
                      Taktil tebranish (Vibration)
                    </p>
                    <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      Telegram va mobil qurilmalarda tebranish
                    </p>
                  </div>
                </div>
                <M3Switch
                  checked={settings.hapticsEnabled}
                  onChange={(nextVal) => {
                    handleUpdate({ hapticsEnabled: nextVal });
                    if (nextVal) triggerFeedback('success');
                  }}
                  label="Taktil tebranish"
                />
              </div>
            </div>
          </div>

          {/* Section: Storage & Cache */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--md-sys-color-warning)]" />
              <span>Xotira &amp; Kesh boshqaruvi</span>
            </h3>

            <div className="bg-[var(--md-sys-color-surface-container-low)] p-4 rounded-[20px] space-y-3 border border-[var(--md-sys-color-outline-variant)]/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">Lokal to&apos;plamlar:</span>
                <span className="font-mono font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {storageStats.totalPacks} ta to&apos;plam
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">Saqlangan savollar:</span>
                <span className="font-mono font-bold text-[var(--md-sys-color-on-surface)] tabular-nums">
                  {storageStats.totalQuestions} ta savol
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">Bulut holati:</span>
                <span
                  className={`font-semibold ${
                    user ? 'text-[var(--md-sys-color-success)]' : 'text-[var(--md-sys-color-warning)]'
                  }`}
                >
                  {user ? `Ulangan (${user.email?.split('@')[0]})` : 'Faqat oflayn rejimda'}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40 flex gap-2">
                <M3Button
                  variant="outlined"
                  size="sm"
                  onClick={() => setShowClearConfirm(true)}
                  icon={<Trash2 className="w-4 h-4 text-[var(--md-sys-color-error)]" />}
                  className="flex-1 text-[var(--md-sys-color-error)] border-[var(--md-sys-color-error)]/40"
                >
                  Keshni tozalash
                </M3Button>
                {user && (
                  <M3Button
                    variant="tonal"
                    size="sm"
                    onClick={async () => {
                      triggerFeedback('click');
                      const ok = await dataService.syncToCloud();
                      if (ok) showToast('Bulut bilan sinxronlandi!');
                    }}
                    icon={<RefreshCcw className="w-4 h-4" />}
                    className="flex-1"
                  >
                    Sinxronlash
                  </M3Button>
                )}
              </div>
            </div>
          </div>

          {/* Section: Telegram Bot & Mini App */}
          <div>
            <h3 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-3 flex items-center gap-2">
              <ExternalLink className="w-4 h-4 text-[var(--md-sys-color-primary)]" />
              <span>Telegram Bot &amp; Mini App</span>
            </h3>

            <div className="bg-[var(--md-sys-color-secondary-container)]/45 p-4 rounded-[20px] space-y-3 border border-[var(--md-sys-color-outline-variant)]/50">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                  Bot foydalanuvchi nomi:
                </span>
                <span className="font-mono font-bold text-[var(--md-sys-color-on-surface)]">
                  @{telegramBotUsername}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--md-sys-color-on-surface-variant)]">Mini App holati:</span>
                <span
                  className={`font-semibold ${
                    botActive
                      ? 'text-[var(--md-sys-color-success)]'
                      : botConfigured && botError
                        ? 'text-[var(--md-sys-color-error)]'
                        : 'text-[var(--md-sys-color-warning)]'
                  }`}
                >
                  {botActive
                    ? 'Faol va sozlangan'
                    : botConfigured && botError
                      ? 'Token xato yoki eskirgan (BotFather)'
                      : 'Kutilmoqda (Token kiritilmoqda)'}
                </span>
              </div>

              <div className="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/40 flex flex-col gap-2">
                <a
                  href={`https://t.me/${telegramBotUsername}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 px-4 bg-[var(--md-sys-color-primary)] hover:brightness-105 text-[var(--md-sys-color-on-primary)] rounded-full font-semibold text-xs transition-all flex items-center justify-center gap-2 shadow-[var(--md-sys-elevation-1)] m3-focus-ring"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Telegram botni ochish (@{telegramBotUsername})</span>
                </a>
                <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                  {botConfigured && botError ? (
                    <>
                      Hozirgi <code className="font-bold">TELEGRAM_BOT_TOKEN</code> Telegram tomonidan rad etildi (
                      {botError}). <code className="font-bold">@BotFather</code> orqali yangi token olib sozlang.
                    </>
                  ) : (
                    <>
                      Tavsiya etilgan bot nomlari: <code className="font-bold">@MasteryQuizBot</code>,{' '}
                      <code className="font-bold">@MasteryQuiz_Bot</code>,{' '}
                      <code className="font-bold">@HemisMasteryBot</code>. Tokenni{' '}
                      <code className="font-bold">.env</code> fayliga <code className="font-bold">TELEGRAM_BOT_TOKEN</code>{' '}
                      sifatida joylang.
                    </>
                  )}
                </p>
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
              O&apos;zbekiston talabalari uchun 100% bepul ochiq ta&apos;lim loyihasi. Hech qanday to&apos;lovsiz,
              cheklovlarsiz o&apos;rganing.
            </p>
          </div>
        </div>
      </M3Dialog>

      {/* Confirmation Dialog for Cache Clear */}
      <M3Dialog
        isOpen={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        title="Keshni tozalash"
        zIndexClass="z-[120]"
        maxWidthClass="max-w-sm"
        footer={
          <div className="flex justify-end gap-2">
            <M3Button variant="text" size="sm" onClick={() => setShowClearConfirm(false)}>
              Bekor qilish
            </M3Button>
            <M3Button variant="destructive" size="sm" onClick={handleClearCache}>
              Tozalash
            </M3Button>
          </div>
        }
      >
        <div className="p-6">
          <p className="text-xs sm:text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
            Haqiqatan ham keshni tozalamoqchimisiz? Bulutga sinxronlanmagan mehmon to&apos;plamlari va test natijalari
            o&apos;chirilishi mumkin.
          </p>
        </div>
      </M3Dialog>

      {/* In-Modal Toast */}
      <M3Snackbar
        message={toastMessage}
        tone="success"
        icon={<Check className="w-4 h-4" />}
        className="z-[150]"
      />
    </>
  );
}
