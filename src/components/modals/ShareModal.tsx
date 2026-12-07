import { useEffect, useRef, useState } from 'react';
import { Send, Copy, Check, Share2, ExternalLink } from 'lucide-react';
import { M3Dialog } from '../m3/M3Primitives';
import { useLanguage } from '../../context/LanguageContext';
import {
  buildTelegramShareUrl,
  copyTextToClipboard,
  isRunningInTelegram,
  triggerHaptic,
  triggerTelegramShare,
} from '../../services/telegramService';

export interface ShareModalData {
  shareId: string;
  deckName: string;
  questionCount: number;
  telegramUrl: string;
  webUrl: string;
  shareText: string;
}

interface ShareModalProps {
  shareData: ShareModalData | null;
  onClose: () => void;
  onToast?: (message: string, tone?: 'success' | 'error' | 'default') => void;
}

export default function ShareModal({ shareData, onClose, onToast }: ShareModalProps) {
  const { t } = useLanguage();
  const [copiedWeb, setCopiedWeb] = useState(false);
  const [isSendingTelegram, setIsSendingTelegram] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopiedWeb(false);
    setIsSendingTelegram(false);
  }, [shareData?.shareId]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    };
  }, []);

  if (!shareData) return null;

  const insideTelegram = isRunningInTelegram();
  const externalTelegramHref = buildTelegramShareUrl(
    shareData.telegramUrl,
    shareData.shareText
  );

  const handleTelegramShareClick = async () => {
    if (isSendingTelegram) return;
    setIsSendingTelegram(true);
    try {
      await triggerTelegramShare({
        shareId: shareData.shareId,
        deckName: shareData.deckName,
        text: shareData.shareText,
      });
      onClose();
    } catch (err) {
      console.error('Telegram share failed:', err);
      onToast?.(t('telegram.shareFailed'), 'error');
    } finally {
      setIsSendingTelegram(false);
    }
  };

  const handleCopyWebLink = async () => {
    const ok = await copyTextToClipboard(shareData.webUrl);
    if (ok) {
      triggerHaptic('success');
      setCopiedWeb(true);
      onToast?.(t('share.webLinkCopied'), 'success');
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopiedWeb(false), 2200);
    } else {
      triggerHaptic('error');
      onToast?.(t('telegram.shareFailed'), 'error');
    }
  };

  return (
    <M3Dialog
      isOpen={Boolean(shareData)}
      onClose={onClose}
      variant="sheet"
      title={t('share.modalTitle')}
      subtitle={t('share.modalSubtitle', { count: shareData.questionCount })}
      icon={<Share2 className="w-5 h-5" />}
      maxWidthClass="max-w-md"
    >
      <div className="p-4 sm:p-6 space-y-4 w-full max-w-full min-w-0 overflow-x-hidden break-words">
        {/* Deck Summary Card */}
        <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/50 w-full min-w-0">
          <h3 className="m3-title text-base sm:text-lg text-[var(--md-sys-color-on-surface)] break-words [overflow-wrap:anywhere]">
            {shareData.deckName}
          </h3>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 leading-relaxed break-words">
            {t('share.linkReadyHint')}
          </p>
        </div>

        {/* Dual Action Buttons */}
        <div className="flex flex-col gap-3 w-full min-w-0">
          {/* Option 1: Telegramda ulashish */}
          {insideTelegram ? (
            <button
              type="button"
              disabled={isSendingTelegram}
              onClick={handleTelegramShareClick}
              className="w-full min-w-0 max-w-full min-h-[60px] px-4 py-3.5 rounded-[18px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-[var(--md-sys-elevation-1)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center gap-3.5 text-left cursor-pointer disabled:opacity-60 m3-focus-ring"
            >
              <div className="w-10 h-10 rounded-[12px] bg-white/15 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-bold leading-tight break-words">
                  {t('share.telegramBtn')}
                </p>
                <p className="text-[11px] sm:text-xs opacity-90 mt-0.5 break-words">
                  {t('share.telegramDesc')}
                </p>
              </div>
            </button>
          ) : (
            <a
              href={externalTelegramHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                triggerHaptic('light');
                onClose();
              }}
              className="w-full min-w-0 max-w-full min-h-[60px] px-4 py-3.5 rounded-[18px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] shadow-[var(--md-sys-elevation-1)] hover:brightness-105 active:scale-[0.99] transition-all flex items-center gap-3.5 text-left cursor-pointer m3-focus-ring no-underline"
            >
              <div className="w-10 h-10 rounded-[12px] bg-white/15 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-bold leading-tight break-words">
                  {t('share.telegramBtn')}
                </p>
                <p className="text-[11px] sm:text-xs opacity-90 mt-0.5 break-words">
                  {t('share.telegramDesc')}
                </p>
              </div>
              <ExternalLink className="w-4 h-4 shrink-0 opacity-80" />
            </a>
          )}

          {/* Option 2: Havoladan nusxa olish (Copy Web Link) */}
          <button
            type="button"
            onClick={handleCopyWebLink}
            className="w-full min-w-0 max-w-full min-h-[60px] px-4 py-3.5 rounded-[18px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border border-[var(--md-sys-color-outline-variant)]/40 hover:brightness-95 active:scale-[0.99] transition-all flex items-center gap-3.5 text-left cursor-pointer m3-focus-ring"
          >
            <div className="w-10 h-10 rounded-[12px] bg-[var(--md-sys-color-surface-container-lowest)]/80 text-[var(--md-sys-color-secondary)] flex items-center justify-center shrink-0">
              {copiedWeb ? <Check className="w-5 h-5 text-[var(--md-sys-color-success)]" /> : <Copy className="w-5 h-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm sm:text-base font-bold leading-tight break-words">
                {copiedWeb ? t('common.copied') : t('share.copyWebBtn')}
              </p>
              <p className="text-[11px] sm:text-xs opacity-80 mt-0.5 truncate">
                {shareData.webUrl}
              </p>
            </div>
          </button>
        </div>
      </div>
    </M3Dialog>
  );
}
