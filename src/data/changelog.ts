export interface LocalizedChangelogCopy {
  uz: string;
  en: string;
}

export interface ChangelogEntry {
  id: string;
  version: string;
  date: string;
  title: string | LocalizedChangelogCopy;
  description: string | LocalizedChangelogCopy;
  howToUse: string | LocalizedChangelogCopy;
}

export interface ResolvedChangelogEntry {
  id: string;
  version: string;
  date: string;
  title: string;
  description: string;
  howToUse: string;
}

export const LAST_SEEN_VERSION_STORAGE_KEY = 'last_seen_version';

/**
 * GOLDEN RULE FOR FUTURE UPDATES:
 * Whenever a new feature is added, prepend a new entry at the top of CHANGELOG
 * (updating version/date) explaining what it does and exactly how to enable or toggle it.
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    id: 'financial-shield-250',
    version: '2.5.0',
    date: '2026-12-08',
    title: {
      uz: 'Moliyaviy Qalqon (Stipendiya va Kredit Himoyasi)',
      en: 'Financial Shield (Scholarship & Loan Guard)',
    },
    description: {
      uz: "Joriy GPA körsatkiçingiz (2.0–5.0), oylik stipendiya holati va fanlar soniga qarab davlat stipendiyasi hamda ta'lim krediti qoplami xavfini real vaqtda kuzatib boradi.",
      en: 'Monitors your current GPA (2.0–5.0), stipend status, and subject count to alert you early if your state stipend or full loan coverage is at risk.',
    },
    howToUse: {
      uz: "Asosiy sahifada (Daşbord) 'Moliyaviy Qalqon' kartasidagi 'Tahrirlaş' tugmasini bosing yoki Sozlamalar → Moliyaviy Qalqon & GPA Profili bölimidan GPA va fanlar sonini kiriting.",
      en: "Tap Update GPA directly on the Financial Shield card on the Home Dashboard, or go to Settings → Scholarship & Loan Shield to enter your GPA and stipend status.",
    },
  },
  {
    id: 'sessiya-survival-250',
    version: '2.5.0',
    date: '2026-12-08',
    title: {
      uz: 'Sessiya Omon Qoliş Rejimi va Savol Bayroqçasi',
      en: 'Sessiya Survival Offline Cache & Question Flagging',
    },
    description: {
      uz: "Kuchsiz Wi-Fi şaroitida ham testlar töxtab qolmasligi uçun keyingi 50 ta savolni oflayn keşga oldindan saqlaydi. Şuningdek, örganiş vaqtida xato yoki noaniq savollarni belgilab qöyiş mumkin.",
      en: 'Pre-caches the next 50 questions locally for unstable Wi-Fi during exam week, and adds a quick Flag button on study question cards to report flawed items.',
    },
    howToUse: {
      uz: "Oflayn keş uçun: Sozlamalar → Xotira & Keş boşqaruvi → 'Sessiya Omon Qoliş Rejimi'ni yoqing. Savolni belgilaş uçun: Örganiş kartasining yuqori öng burçagidagi bayroqça belgisini bosing.",
      en: 'Go to Settings → Storage & Cache and toggle Sessiya Survival Mode on. To flag a question during Study mode, tap the Flag icon at the top-right of the question card.',
    },
  },
  {
    id: 'metacognitive-mode-250',
    version: '2.5.0',
    date: '2026-12-08',
    title: {
      uz: 'Metakognitiv Rejim (İşonçni Baholaş)',
      en: 'Metacognitive Mode (Confidence Grading)',
    },
    description: {
      uz: "Variantlarni körişdan oldin javobga qançalik işonişingizni (Taxmin, Şubhali, Aniq) belgilatib, ilmiy asoslangan Leitner oraliqli takrorlaş intervallarini moslaydi.",
      en: 'Asks you to rate your confidence (Guess, Unsure, or Certain) before options appear, tuning spaced-repetition intervals with hypercorrection feedback.',
    },
    howToUse: {
      uz: "Sozlamalar → Örganiş & Test vaqti → 'Metakognitiv rejim (İşonçni baholaş)' kalitini yoqing (ixtiyoriy, sukut böyiça öçiq).",
      en: 'Go to Settings → Study & Exam Timing → toggle Metacognitive Mode (Confidence Grading) on (opt-in, off by default).',
    },
  },
  {
    id: 'learning-from-mistakes-250',
    version: '2.5.0',
    date: '2026-12-08',
    title: {
      uz: "Xatolardan O'rganish (Xatolar Klinikasi)",
      en: 'Learning from Mistakes (Mistake Clinic)',
    },
    description: {
      uz: "Qayta-qayta xato qilingan (2+ marta) yoki Leitner 1-qutisida qolgan savollarni avtomatik yiğib, stresssiz va maqsadli maşğulotda mustahkamlaşga yordam beradi.",
      en: 'Automatically collects questions with 2+ lapses or still in Leitner Box 1 into a dedicated, low-stress practice clinic.',
    },
    howToUse: {
      uz: "Asosiy sahifadagi 'Xatolardan O'rganish' kartasini tanlang va 'Xatolar klinikasini boşlaş' tugmasini bosing.",
      en: 'Open the Learning from Mistakes card on the Home Dashboard and tap Start Mistake Clinic.',
    },
  },
  {
    id: 'ai-question-generator-250',
    version: '2.5.0',
    date: '2026-12-08',
    title: {
      uz: 'AI Savol Generatori Yangilanişlari',
      en: 'AI Question Generator Updates',
    },
    description: {
      uz: "AI endi 'Matnga köra' kabi manbaga boğliq iboralarsiz 100% mustaqil va haqiqiy imtihon darajasidagi HEMIS test savollarini PDF, DOCX va matndan tuzadi.",
      en: 'AI now generates 100% standalone, self-contained HEMIS multiple-choice questions from lecture notes, PDFs, or DOCX files without passage-dependent phrasing.',
    },
    howToUse: {
      uz: "Sinov platformasi (HEMIS Imtihon) → 'AI Gen' tabiga öting, mavzu matni yoki faylni yuklang va 'Savollar yaratiş' tugmasini bosing.",
      en: 'Open Exam Platform → AI Gen tab, paste lecture notes or upload a PDF/DOCX file, and generate standalone questions.',
    },
  },
  {
    id: 'telegram-sharing-core-240',
    version: '2.4.0',
    date: '2026-11-20',
    title: {
      uz: 'Telegram Guruhlariga Ulaşiş va Leitner Tizimi',
      en: 'Telegram Group Sharing & Leitner Study System',
    },
    description: {
      uz: "Test töplamlarini tizimga kirmasdan 7 kunlik havola yoki Telegram guruhi (/share) orqali ulaşiş, şuningdek 3 qutili Leitner usulida 100% yod oliş.",
      en: 'Share decks via 7-day web links or Telegram groups (/share) without sign-in, and master topics with 3-box Leitner spaced repetition.',
    },
    howToUse: {
      uz: "Istalgan töplamdagi 'Ulaşiş' tugmasini bosing yoki Telegram guruhida /share buyruğini yuboring.",
      en: 'Tap Share on any question pack or send /share inside a Telegram group where the bot is a member.',
    },
  },
];

export const CURRENT_APP_VERSION: string = CHANGELOG[0]?.version || '2.5.0';

function resolveLocalizedText(
  value: string | LocalizedChangelogCopy,
  language: 'uz' | 'en'
): string {
  if (typeof value === 'string') return value;
  return value[language] || value.en || value.uz;
}

export function getLocalizedChangelog(language: 'uz' | 'en'): ResolvedChangelogEntry[] {
  return CHANGELOG.map((entry) => ({
    id: entry.id,
    version: entry.version,
    date: entry.date,
    title: resolveLocalizedText(entry.title, language),
    description: resolveLocalizedText(entry.description, language),
    howToUse: resolveLocalizedText(entry.howToUse, language),
  }));
}

export function getLastSeenVersion(): string | null {
  try {
    return localStorage.getItem(LAST_SEEN_VERSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function markVersionAsSeen(version: string = CURRENT_APP_VERSION): void {
  try {
    localStorage.setItem(LAST_SEEN_VERSION_STORAGE_KEY, version);
  } catch {}
}

export function shouldShowWhatsNewModal(version: string = CURRENT_APP_VERSION): boolean {
  return getLastSeenVersion() !== version;
}
