import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  HelpCircle,
  BookOpen,
  ClipboardCheck,
  ChevronDown,
  ExternalLink,
  Send,
  AlertCircle,
  Info,
  ArrowRight,
} from 'lucide-react';
import { triggerFeedback } from '../../services/dataService';
import { useLanguage } from '../../context/LanguageContext';
import { HELP_FAQS_BY_LANG } from '../../translations';
import { M3Button, M3Dialog, M3Tabs, M3TabOption } from '../m3/M3Primitives';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAbout?: () => void;
}

type HelpTabId = 'leitner' | 'hemis' | 'faq' | 'support';

export default function HelpModal({ isOpen, onClose, onOpenAbout }: HelpModalProps) {
  const { language, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<HelpTabId>('leitner');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [botUsername, setBotUsername] = useState('MasteryQuizBot');

  React.useEffect(() => {
    if (isOpen) {
      fetch('/api/telegram/status')
        .then((r) => r.json())
        .then((data) => {
          if (data?.username) {
            const cleanUsername = String(data.username)
              .trim()
              .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
              .replace(/^@+/, '')
              .split(/[/?#]/)[0];
            if (cleanUsername) setBotUsername(cleanUsername);
          }
        })
        .catch(() => {});
    }
  }, [isOpen]);

  const faqs = HELP_FAQS_BY_LANG[language];

  const tabs: M3TabOption<HelpTabId>[] = [
    { id: 'leitner', label: t('help.tabLeitner'), icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'hemis', label: t('help.tabHemis'), icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'faq', label: t('help.tabFaq'), icon: <HelpCircle className="w-3.5 h-3.5" /> },
    { id: 'support', label: t('help.tabSupport'), icon: <Send className="w-3.5 h-3.5" /> },
  ];

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={onClose}
      variant="sheet"
      title={t('help.title')}
      subtitle={t('help.subtitle')}
      icon={<HelpCircle className="w-5 h-5" />}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
          {onOpenAbout ? (
            <M3Button
              variant="tonal"
              onClick={() => {
                triggerFeedback('click');
                onClose();
                onOpenAbout();
              }}
              icon={<Info className="w-4 h-4" />}
              className="w-full sm:w-auto"
            >
              <span>{t('help.openFullGuide')}</span>
              <ArrowRight className="w-4 h-4" />
            </M3Button>
          ) : (
            <span />
          )}
          <M3Button variant="filled" onClick={onClose} className="w-full sm:w-auto">
            {t('common.understand')}
          </M3Button>
        </div>
      }
    >
      <div className="px-4 sm:px-6 pt-4 w-full max-w-full min-w-0 overflow-x-hidden">
        <M3Tabs
          tabs={tabs}
          activeTab={activeTab}
          onChange={(id) => {
            triggerFeedback('click');
            setActiveTab(id);
          }}
        />
      </div>

      <div className="p-4 sm:p-6 space-y-5 text-left w-full max-w-full min-w-0 overflow-x-hidden break-words">
        {activeTab === 'leitner' && (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--md-sys-color-primary-container)]/60 border border-[var(--md-sys-color-primary)]/25 rounded-[18px]">
              <h3 className="text-sm font-bold text-[var(--md-sys-color-on-primary-container)] mb-1">
                {t('help.leitnerHeading')}
              </h3>
              <p className="text-xs text-[var(--md-sys-color-on-primary-container)]/85 leading-relaxed">
                {t('help.leitnerIntro')}
              </p>
            </div>

            {/* 3 Boxes Graphic */}
            <div className="space-y-3">
              <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-warning-container)]/75 border border-[var(--md-sys-color-warning)]/30 flex items-start gap-3">
                <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-warning)] text-[var(--md-sys-color-on-warning)] font-bold text-sm flex items-center justify-center shrink-0">
                  1
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--md-sys-color-on-warning-container)]">
                    {t('help.box1Title')}
                  </h4>
                  <p className="text-xs text-[var(--md-sys-color-on-warning-container)]/85 mt-0.5 leading-relaxed">
                    {t('help.box1Desc')}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-primary-container)]/75 border border-[var(--md-sys-color-primary)]/30 flex items-start gap-3">
                <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold text-sm flex items-center justify-center shrink-0">
                  2
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--md-sys-color-on-primary-container)]">
                    {t('help.box2Title')}
                  </h4>
                  <p className="text-xs text-[var(--md-sys-color-on-primary-container)]/85 mt-0.5 leading-relaxed">
                    {t('help.box2Desc')}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-success-container)]/75 border border-[var(--md-sys-color-success)]/30 flex items-start gap-3">
                <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)] font-bold text-sm flex items-center justify-center shrink-0">
                  3
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--md-sys-color-on-success-container)]">
                    {t('help.box3Title')}
                  </h4>
                  <p className="text-xs text-[var(--md-sys-color-on-success-container)]/85 mt-0.5 leading-relaxed">
                    {t('help.box3Desc')}
                  </p>
                </div>
              </div>
            </div>

            {/* Golden Rule */}
            <div className="p-4 bg-[var(--md-sys-color-error-container)] border border-[var(--md-sys-color-error)]/30 rounded-[18px] flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[var(--md-sys-color-error)] shrink-0 mt-0.5" />
              <p className="text-xs text-[var(--md-sys-color-on-error-container)] leading-relaxed font-medium">
                <strong>{t('help.goldenRuleTitle')}</strong> {t('help.goldenRuleDesc')}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'hemis' && (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--md-sys-color-success-container)]/60 border border-[var(--md-sys-color-success)]/25 rounded-[18px]">
              <h3 className="text-sm font-bold text-[var(--md-sys-color-on-success-container)] mb-1">
                {t('help.hemisHeading')}
              </h3>
              <p className="text-xs text-[var(--md-sys-color-on-success-container)]/85 leading-relaxed">
                {t('help.hemisIntro')}
              </p>
            </div>

            <div className="space-y-2 text-xs text-[var(--md-sys-color-on-surface)]">
              <div className="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-[14px] flex items-center justify-between border border-[var(--md-sys-color-outline-variant)]/50">
                <span className="font-semibold">{t('help.hemisQCountLabel')}</span>
                <span className="font-mono font-bold">{t('help.hemisQCountVal')}</span>
              </div>
              <div className="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-[14px] flex items-center justify-between border border-[var(--md-sys-color-outline-variant)]/50">
                <span className="font-semibold">{t('help.hemisTimeLabel')}</span>
                <span className="font-mono font-bold">{t('help.hemisTimeVal')}</span>
              </div>
              <div className="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-[14px] flex items-center justify-between border border-[var(--md-sys-color-outline-variant)]/50">
                <span className="font-semibold">{t('help.hemisFlagLabel')}</span>
                <span className="text-[var(--md-sys-color-success)] font-semibold">{t('help.hemisFlagVal')}</span>
              </div>
            </div>

            <div>
              <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-2">
                {t('help.gradingScale')}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs w-full min-w-0">
                <div className="p-3 bg-[var(--md-sys-color-success-container)] border border-[var(--md-sys-color-success)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-success-container)]">86% – 100% (A)</p>
                  <p className="text-[var(--md-sys-color-on-success-container)]/80 text-[11px]">{t('help.gradeA')}</p>
                </div>
                <div className="p-3 bg-[var(--md-sys-color-primary-container)] border border-[var(--md-sys-color-primary)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-primary-container)]">71% – 85% (B)</p>
                  <p className="text-[var(--md-sys-color-on-primary-container)]/80 text-[11px]">{t('help.gradeB')}</p>
                </div>
                <div className="p-3 bg-[var(--md-sys-color-warning-container)] border border-[var(--md-sys-color-warning)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-warning-container)]">56% – 70% (C)</p>
                  <p className="text-[var(--md-sys-color-on-warning-container)]/80 text-[11px]">{t('help.gradeC')}</p>
                </div>
                <div className="p-3 bg-[var(--md-sys-color-error-container)] border border-[var(--md-sys-color-error)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-error-container)]">0% – 55% (F)</p>
                  <p className="text-[var(--md-sys-color-on-error-container)]/80 text-[11px]">{t('help.gradeF')}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'faq' && (
          <div className="space-y-3">
            {faqs.map((faq, index) => {
              const isOpenFaq = openFaqIndex === index;
              return (
                <div
                  key={index}
                  className="border border-[var(--md-sys-color-outline-variant)]/60 rounded-[18px] overflow-hidden bg-[var(--md-sys-color-surface-container-low)]"
                >
                  <button
                    type="button"
                    aria-expanded={isOpenFaq}
                    onClick={() => {
                      triggerFeedback('click');
                      setOpenFaqIndex(isOpenFaq ? null : index);
                    }}
                    className="w-full p-4 flex items-center justify-between gap-3 text-left font-semibold text-xs sm:text-sm text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)] transition-colors cursor-pointer m3-focus-ring"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] shrink-0 transition-transform ${
                        isOpenFaq ? 'rotate-180 text-[var(--md-sys-color-primary)]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence>
                    {isOpenFaq && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="px-4 pb-4 text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed border-t border-[var(--md-sys-color-outline-variant)]/40 pt-2.5"
                      >
                        {faq.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'support' && (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--md-sys-color-secondary-container)]/60 border border-[var(--md-sys-color-secondary)]/25 rounded-[18px] flex items-start gap-3">
              <Send className="w-5 h-5 text-[var(--md-sys-color-secondary)] shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-[var(--md-sys-color-on-secondary-container)]">
                  {t('help.supportTitle')}
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-secondary-container)]/85 mt-1 leading-relaxed">
                  {t('help.supportDesc')}
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href={`https://t.me/${botUsername}`}
                target="_blank"
                rel="noreferrer"
                className="w-full p-3.5 bg-[var(--md-sys-color-primary-container)] hover:brightness-95 rounded-[16px] text-xs font-bold text-[var(--md-sys-color-on-primary-container)] flex items-center justify-between transition-all m3-focus-ring"
              >
                <span className="flex items-center gap-2">
                  <Send className="w-4 h-4" />
                  {t('help.supportBotLabel', { username: botUsername })}
                </span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <div className="p-4 bg-[var(--md-sys-color-surface-container-low)] rounded-[18px] border border-[var(--md-sys-color-outline-variant)]/50 text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                <p className="font-bold text-[var(--md-sys-color-on-surface)] mb-1">
                  {t('help.supportDevTitle')}
                </p>
                <p>{t('help.supportDevDesc')}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </M3Dialog>
  );
}
