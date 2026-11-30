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
} from 'lucide-react';
import { triggerFeedback } from '../../services/dataService';
import { M3Button, M3Dialog, M3Tabs, M3TabOption } from '../m3/M3Primitives';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type HelpTabId = 'leitner' | 'hemis' | 'faq' | 'support';

export default function HelpModal({ isOpen, onClose }: HelpModalProps) {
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

  const faqs = [
    {
      q: "MasteryQuiz internet bo'lmaganda ham ishlaydimi?",
      a: "Ha! MasteryQuiz to'liq oflayn (Offline-First) arxitekturada ishlaydi. Siz yuklagan to'plamlar telefoningiz xotirasida saqlanadi va metroda, yo'lda yoki internet uzilganda ham bemalol test yechishingiz mumkin.",
    },
    {
      q: 'Boshqa telefonda yoki noutbukda kirganimda savollarim qoladimi?',
      a: "Ha, buning uchun 'Google bilan kirish' tugmasi orqali hisobingizga kiring. Barcha to'plamlaringiz va test natijalaringiz xavfsiz bulut bazasiga sinxronlanadi va har qanday qurilmangizda darhol aks etadi.",
    },
    {
      q: "Yangi savollar to'plamini qanday kiritish mumkin?",
      a: "'Yangi to'plam' tugmasini bosing. Siz o'z faningizga oid HEMIS test matnini nusxalab to'g'ridan-to'g'ri joylashingiz yoki 'AI Generator' yordamida mavzu nomini yozib, avtomatik testlar tuzishingiz mumkin.",
    },
    {
      q: "Tezkor test va Leitner o'rganish o'rtasida qanday farq bor?",
      a: "Leitner usulida savollar 3 ta qutiga bo'linadi va xato qilsangiz qaytadan o'rgatadi. 'Tezkor test' rejimida esa qutilar siljimaydi — u imtihon oldidan 2-3 daqiqa ichida o'zingizni sinab olish uchun mo'ljallangan.",
    },
    {
      q: 'MasteryQuiz mutlaqo bepulmi?',
      a: 'Ha, 100% mutlaqo bepul! Hech qanday yashirin tolovlar, obunalar yoki cheklovlar yoq. Barcha imkoniyatlar talabalar uchun ochiq.',
    },
  ];

  const tabs: M3TabOption<HelpTabId>[] = [
    { id: 'leitner', label: 'Leitner usuli', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'hemis', label: 'HEMIS Imtihon', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
    { id: 'faq', label: 'Savol-Javob', icon: <HelpCircle className="w-3.5 h-3.5" /> },
    { id: 'support', label: 'Murojaat', icon: <Send className="w-3.5 h-3.5" /> },
  ];

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={onClose}
      variant="sheet"
      title="Yordam & Qo'llanma"
      subtitle="Ilovadan foydalanish qoidalari va qo'llanma"
      icon={<HelpCircle className="w-5 h-5" />}
      maxWidthClass="max-w-lg"
      footer={
        <div className="flex justify-end">
          <M3Button variant="filled" onClick={onClose} className="w-full sm:w-auto">
            Tushundim
          </M3Button>
        </div>
      }
    >
      <div className="px-6 pt-4">
        <M3Tabs
          tabs={tabs}
          activeTab={activeTab}
          onChange={(id) => {
            triggerFeedback('click');
            setActiveTab(id);
          }}
        />
      </div>

      <div className="p-6 space-y-5 text-left">
        {activeTab === 'leitner' && (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--md-sys-color-primary-container)]/60 border border-[var(--md-sys-color-primary)]/25 rounded-[18px]">
              <h3 className="text-sm font-bold text-[var(--md-sys-color-on-primary-container)] mb-1">
                Qanday qilib 100% eslab qolinadi?
              </h3>
              <p className="text-xs text-[var(--md-sys-color-on-primary-container)]/85 leading-relaxed">
                MasteryQuiz olmon olimi Sebastyan Lyaytner (Sebastian Leitner) tomonidan ishlab chiqilgan oraliqli
                takrorlash tizimidan foydalanadi.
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
                    1-Quti: Boshlang&apos;ich daraja
                  </h4>
                  <p className="text-xs text-[var(--md-sys-color-on-warning-container)]/85 mt-0.5 leading-relaxed">
                    Barcha yangi va yaqinda xato qilingan savollar shu yerda bo&apos;ladi. To&apos;g&apos;ri topsangiz
                    2-qutiga ko&apos;tariladi.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-primary-container)]/75 border border-[var(--md-sys-color-primary)]/30 flex items-start gap-3">
                <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold text-sm flex items-center justify-center shrink-0">
                  2
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--md-sys-color-on-primary-container)]">
                    2-Quti: O&apos;rtacha o&apos;zlashtirilgan
                  </h4>
                  <p className="text-xs text-[var(--md-sys-color-on-primary-container)]/85 mt-0.5 leading-relaxed">
                    Bir marta to&apos;g&apos;ri topilgan savollar. Yana bir bor to&apos;g&apos;ri javob bersangiz,
                    3-qutiga o&apos;tadi.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-success-container)]/75 border border-[var(--md-sys-color-success)]/30 flex items-start gap-3">
                <div className="w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-success)] text-[var(--md-sys-color-on-success)] font-bold text-sm flex items-center justify-center shrink-0">
                  3
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--md-sys-color-on-success-container)]">
                    3-Quti: Mukammal o&apos;zlashtirildi
                  </h4>
                  <p className="text-xs text-[var(--md-sys-color-on-success-container)]/85 mt-0.5 leading-relaxed">
                    Ketma-ket to&apos;g&apos;ri topilgan savollar. To&apos;plamdagi barcha savollar 3-qutiga yetganda,
                    to&apos;plam 100% yod olingan hisoblanadi!
                  </p>
                </div>
              </div>
            </div>

            {/* Golden Rule */}
            <div className="p-4 bg-[var(--md-sys-color-error-container)] border border-[var(--md-sys-color-error)]/30 rounded-[18px] flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[var(--md-sys-color-error)] shrink-0 mt-0.5" />
              <p className="text-xs text-[var(--md-sys-color-on-error-container)] leading-relaxed font-medium">
                <strong>Oltin qoida:</strong> Agar istalgan qutidagi savolga adashib xato javob bersangiz, u darhol
                yana 1-qutiga qaytadi. Shunday qilib, xatolaringiz doim nazoratda bo&apos;ladi.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'hemis' && (
          <div className="space-y-4">
            <div className="p-4 bg-[var(--md-sys-color-success-container)]/60 border border-[var(--md-sys-color-success)]/25 rounded-[18px]">
              <h3 className="text-sm font-bold text-[var(--md-sys-color-on-success-container)] mb-1">
                Haqiqiy HEMIS Simulyatsiyasi
              </h3>
              <p className="text-xs text-[var(--md-sys-color-on-success-container)]/85 leading-relaxed">
                Oliy ta&apos;lim muassasalaridagi rasmiy HEMIS elektron imtihon tizimining to&apos;liq nusxasi.
              </p>
            </div>

            <div className="space-y-2 text-xs text-[var(--md-sys-color-on-surface)]">
              <div className="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-[14px] flex items-center justify-between border border-[var(--md-sys-color-outline-variant)]/50">
                <span className="font-semibold">Savollar soni:</span>
                <span className="font-mono font-bold">25 ta tasodifiy savol</span>
              </div>
              <div className="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-[14px] flex items-center justify-between border border-[var(--md-sys-color-outline-variant)]/50">
                <span className="font-semibold">Ajratilgan vaqt:</span>
                <span className="font-mono font-bold">25 daqiqa</span>
              </div>
              <div className="p-3.5 bg-[var(--md-sys-color-surface-container-low)] rounded-[14px] flex items-center justify-between border border-[var(--md-sys-color-outline-variant)]/50">
                <span className="font-semibold">Shubhali savollarni belgilash (Flag):</span>
                <span className="text-[var(--md-sys-color-success)] font-semibold">Mavjud (sariq belgi)</span>
              </div>
            </div>

            <div>
              <h4 className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mb-2">
                Baholash shkalasi
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-3 bg-[var(--md-sys-color-success-container)] border border-[var(--md-sys-color-success)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-success-container)]">86% – 100% (A)</p>
                  <p className="text-[var(--md-sys-color-on-success-container)]/80 text-[11px]">A&apos;lo natija</p>
                </div>
                <div className="p-3 bg-[var(--md-sys-color-primary-container)] border border-[var(--md-sys-color-primary)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-primary-container)]">71% – 85% (B)</p>
                  <p className="text-[var(--md-sys-color-on-primary-container)]/80 text-[11px]">Yaxshi natija</p>
                </div>
                <div className="p-3 bg-[var(--md-sys-color-warning-container)] border border-[var(--md-sys-color-warning)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-warning-container)]">56% – 70% (C)</p>
                  <p className="text-[var(--md-sys-color-on-warning-container)]/80 text-[11px]">Qoniqarli</p>
                </div>
                <div className="p-3 bg-[var(--md-sys-color-error-container)] border border-[var(--md-sys-color-error)]/30 rounded-[14px]">
                  <p className="font-bold text-[var(--md-sys-color-on-error-container)]">0% – 55% (F)</p>
                  <p className="text-[var(--md-sys-color-on-error-container)]/80 text-[11px]">Qayta topshirish</p>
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
                  Telegram Hamjamiyati
                </h4>
                <p className="text-xs text-[var(--md-sys-color-on-secondary-container)]/85 mt-1 leading-relaxed">
                  Savollaringiz, takliflaringiz yoki xatoliklar haqida bizning Telegram guruhimizga yozishingiz mumkin.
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
                  Telegram Bot: @{botUsername}
                </span>
                <ExternalLink className="w-4 h-4" />
              </a>

              <div className="p-4 bg-[var(--md-sys-color-surface-container-low)] rounded-[18px] border border-[var(--md-sys-color-outline-variant)]/50 text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                <p className="font-bold text-[var(--md-sys-color-on-surface)] mb-1">Dasturchiga murojaat:</p>
                <p>
                  Har qanday savol yoki universitet test bazalarini integratsiya qilish bo&apos;yicha yordam kerak
                  bo&apos;lsa, xursandchilik bilan ko&apos;maklashamiz.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </M3Dialog>
  );
}
