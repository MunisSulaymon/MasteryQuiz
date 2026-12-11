import {
  QuizPack,
  ExamQuestion,
  ExamHistory,
  Question,
  ReviewState,
  ConfidenceRating,
  ConfidenceHistoryEntry,
} from '../types';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { triggerHaptic, isRunningInTelegram } from './telegramService';
import { parseQuestions } from '../utils';
import { clampGpa, clampSubjectCount } from '../utils/scholarshipUtils';
import { storageDebounce } from '../utils/storageDebounce';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  writeBatch, 
  serverTimestamp 
} from 'firebase/firestore';

const STORAGE_KEY = 'masteryquiz_guest_data';
export const FLAGGED_QUESTIONS_STORAGE_KEY = 'flagged_questions';
export const SESSIYA_CACHE_STORAGE_KEY = 'masteryquiz_sessiya_cache';
const LOCAL_STORAGE_DEBOUNCE_MS = 500;
const SESSIYA_CACHE_LIMIT = 50;
const SESSIYA_MAX_CACHED_DECKS = 10;
const CLOUD_FETCH_TIMEOUT_MS = 4500;

export interface FlaggedQuestionEntry {
  id: string;
  reason: string;
  timestamp: number;
}

interface SessiyaCachedDeck {
  packId: string;
  cachedAt: number;
  questions: ExamQuestion[];
  studyQuestions: Question[];
}

export type ThemeColorSeed = 'indigo' | 'teal' | 'violet' | 'amber';
export type AppLanguage = 'uz' | 'en';

export interface AppSettings {
  lastSynced?: number;
  dismissedBanners: string[];
  questionTimer: number; // 0 = off, 15, 20, 30, 45 seconds
  defaultSetSize: number; // 10, 15, 20, 25, 30
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  theme: 'light' | 'dark' | 'system';
  colorSeed: ThemeColorSeed;
  language: AppLanguage;
  examQuestionCount: number;
  examTimeMinutes: number;
  dailyQuestionTarget: number;
  enableConfidenceGrading: boolean;
  dailyReminderEnabled: boolean;
  dailyReminderTime: string;
  timezoneOffsetMinutes: number;
  reminderSettingsUpdatedAt?: number;
  currentGpa: number; // 2.0 to 5.0
  receivesStipend: boolean;
  subjectCount: number; // 1 to 20
  sessiyaSurvivalMode: boolean;
}

export interface DailyProgress {
  todayDate: string; // YYYY-MM-DD in local calendar
  todayAnswered: number;
  streakDays: number;
  lastGoalMetDate: string | null;
  tipIndex: number;
}

interface AppData {
  packs: QuizPack[];
  questions: { [packId: string]: ExamQuestion[] };
  examHistory: ExamHistory[];
  packData: { [packId: string]: any };
  settings: AppSettings;
  dailyProgress: DailyProgress;
}

function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPreviousLocalDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

const DEFAULT_SETTINGS: AppSettings = {
  dismissedBanners: [],
  questionTimer: 20,
  defaultSetSize: 20,
  soundEnabled: true,
  hapticsEnabled: true,
  theme: 'system',
  colorSeed: 'indigo',
  language: 'uz',
  examQuestionCount: 25,
  examTimeMinutes: 25,
  dailyQuestionTarget: 20,
  enableConfidenceGrading: false,
  dailyReminderEnabled: true,
  dailyReminderTime: '09:00',
  timezoneOffsetMinutes: typeof Date !== 'undefined' ? -new Date().getTimezoneOffset() : 300,
  reminderSettingsUpdatedAt: 0,
  currentGpa: 3.4,
  receivesStipend: true,
  subjectCount: 5,
  sessiyaSurvivalMode: false,
};

function createDefaultDailyProgress(): DailyProgress {
  return {
    todayDate: getLocalDateKey(),
    todayAnswered: 0,
    streakDays: 0,
    lastGoalMetDate: null,
    tipIndex: 0
  };
}

function createDefaultData(): AppData {
  return {
    packs: [],
    questions: {},
    examHistory: [],
    packData: {},
    settings: { ...DEFAULT_SETTINGS },
    dailyProgress: createDefaultDailyProgress()
  };
}

class DataService {
  private memoryData: AppData = createDefaultData();
  private sessiyaCacheMemory: Record<string, SessiyaCachedDeck> | null = null;

  constructor() {
    this.loadFromLocalStorage();
  }

  private loadFromLocalStorage() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) return;
      const parsed = JSON.parse(data);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;

      const defaults = createDefaultData();
      this.memoryData = {
        ...defaults,
        packs: Array.isArray(parsed.packs) ? parsed.packs : defaults.packs,
        questions:
          parsed.questions && typeof parsed.questions === 'object' && !Array.isArray(parsed.questions)
            ? parsed.questions
            : defaults.questions,
        examHistory: Array.isArray(parsed.examHistory) ? parsed.examHistory : defaults.examHistory,
        packData:
          parsed.packData && typeof parsed.packData === 'object' && !Array.isArray(parsed.packData)
            ? parsed.packData
            : defaults.packData,
        settings: {
          ...defaults.settings,
          ...(parsed.settings && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings)
            ? parsed.settings
            : {}),
          language:
            parsed.settings?.language === 'en' || parsed.settings?.language === 'uz'
              ? parsed.settings.language
              : defaults.settings.language,
          enableConfidenceGrading:
            typeof parsed.settings?.enableConfidenceGrading === 'boolean'
              ? parsed.settings.enableConfidenceGrading
              : defaults.settings.enableConfidenceGrading,
          currentGpa: clampGpa(parsed.settings?.currentGpa, defaults.settings.currentGpa),
          receivesStipend:
            typeof parsed.settings?.receivesStipend === 'boolean'
              ? parsed.settings.receivesStipend
              : defaults.settings.receivesStipend,
          subjectCount: clampSubjectCount(parsed.settings?.subjectCount, defaults.settings.subjectCount),
          sessiyaSurvivalMode:
            typeof parsed.settings?.sessiyaSurvivalMode === 'boolean'
              ? parsed.settings.sessiyaSurvivalMode
              : defaults.settings.sessiyaSurvivalMode,
        },
        dailyProgress: {
          ...defaults.dailyProgress,
          ...(parsed.dailyProgress && typeof parsed.dailyProgress === 'object' && !Array.isArray(parsed.dailyProgress)
            ? parsed.dailyProgress
            : {}),
        },
      };
    } catch (e) {
      console.error('Failed to load from localStorage, resetting to defaults', e);
      this.memoryData = createDefaultData();
    }
  }

  private commitToLocalStorageNow() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.memoryData));
    } catch (e: any) {
      console.error('LocalStorage save failed', e);
      if (e?.name === 'QuotaExceededError' || e?.code === 22 || e?.code === 1014) {
        throw new Error('LOCAL_STORAGE_QUOTA_EXCEEDED');
      }
      throw e;
    }
  }

  private saveToLocalStorage(immediate = false) {
    if (immediate) {
      storageDebounce.cancel(STORAGE_KEY);
      this.commitToLocalStorageNow();
      return;
    }
    storageDebounce.schedule(
      STORAGE_KEY,
      () => {
        try {
          this.commitToLocalStorageNow();
        } catch (err) {
          console.error('Debounced LocalStorage flush error:', err);
        }
      },
      LOCAL_STORAGE_DEBOUNCE_MS
    );
  }

  flushPendingLocalStorage() {
    storageDebounce.flush(STORAGE_KEY);
    storageDebounce.flush(SESSIYA_CACHE_STORAGE_KEY);
  }

  // --- Packs ---

  getPackQuestionCount(pack: QuizPack): number {
    const inlineQuestionsLen = Array.isArray((pack as any)?.questions)
      ? (pack as any).questions.length
      : 0;
    const memoryLen = this.memoryData.questions[pack.id]?.length || 0;
    const storedCount = typeof pack.questionCount === 'number' ? pack.questionCount : 0;
    if (inlineQuestionsLen > 0 || memoryLen > 0 || storedCount > 0) {
      return Math.max(inlineQuestionsLen, memoryLen, storedCount);
    }
    if (pack.inputText) {
      return parseQuestions(pack.inputText).length;
    }
    return 0;
  }

  async resolvePackQuestionCount(pack: QuizPack): Promise<number> {
    const quickCount = this.getPackQuestionCount(pack);
    if (quickCount > 0) return quickCount;
    try {
      const loaded = await this.loadAllQuestionsForStudy(pack.id);
      if (loaded.length > 0) {
        const memPack = this.memoryData.packs.find((p) => p.id === pack.id);
        if (memPack) {
          memPack.questionCount = loaded.length;
          this.saveToLocalStorage();
        }
      }
      return loaded.length;
    } catch {
      return 0;
    }
  }

  private isDeviceOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  }

  private async withCloudTimeout<T>(promise: Promise<T>, timeoutMs = CLOUD_FETCH_TIMEOUT_MS): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('CLOUD_TIMEOUT')), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private readSessiyaCacheMap(): Record<string, SessiyaCachedDeck> {
    if (this.sessiyaCacheMemory !== null) {
      return this.sessiyaCacheMemory;
    }
    try {
      const raw = localStorage.getItem(SESSIYA_CACHE_STORAGE_KEY);
      if (!raw) {
        this.sessiyaCacheMemory = {};
        return this.sessiyaCacheMemory;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        this.sessiyaCacheMemory = {};
        return this.sessiyaCacheMemory;
      }
      this.sessiyaCacheMemory = parsed as Record<string, SessiyaCachedDeck>;
      return this.sessiyaCacheMemory;
    } catch {
      this.sessiyaCacheMemory = {};
      return this.sessiyaCacheMemory;
    }
  }

  private writeSessiyaCacheMap(map: Record<string, SessiyaCachedDeck>) {
    this.sessiyaCacheMemory = map;
    storageDebounce.schedule(
      SESSIYA_CACHE_STORAGE_KEY,
      () => {
        const snapshot = this.sessiyaCacheMemory || map;
        try {
          localStorage.setItem(SESSIYA_CACHE_STORAGE_KEY, JSON.stringify(snapshot));
        } catch (e: any) {
          if (e?.name === 'QuotaExceededError' || e?.code === 22 || e?.code === 1014) {
            const entries = Object.entries(snapshot).sort(
              (a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0)
            );
            while (entries.length > 1) {
              entries.pop();
              try {
                const trimmed = Object.fromEntries(entries);
                this.sessiyaCacheMemory = trimmed;
                localStorage.setItem(SESSIYA_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
                return;
              } catch {}
            }
          }
        }
      },
      LOCAL_STORAGE_DEBOUNCE_MS
    );
  }

  getSessiyaCachedQuestions(packId: string): ExamQuestion[] {
    if (!packId) return [];
    const entry = this.readSessiyaCacheMap()[packId];
    return Array.isArray(entry?.questions) ? entry.questions : [];
  }

  getSessiyaCachedStudyQuestions(packId: string): Question[] {
    if (!packId) return [];
    const entry = this.readSessiyaCacheMap()[packId];
    if (Array.isArray(entry?.studyQuestions) && entry.studyQuestions.length > 0) {
      return entry.studyQuestions;
    }
    if (Array.isArray(entry?.questions) && entry.questions.length > 0) {
      return entry.questions.map((eq, idx) => ({
        id: eq.id || `cached_${idx + 1}`,
        packId,
        stem: eq.text,
        options: eq.options,
        correctAnswer: eq.options[eq.correctIndex] ?? eq.options[0] ?? '',
        box: 1,
        leitnerBox: 1,
        wrongCount: eq.timesIncorrect || 0,
        lapseCount: eq.timesIncorrect || 0,
      }));
    }
    return [];
  }

  async prefetchSessiyaQuestions(
    packId: string,
    options?: {
      startIndex?: number;
      limit?: number;
      force?: boolean;
      candidateQuestions?: Array<Question | ExamQuestion>;
    }
  ): Promise<ExamQuestion[]> {
    if (!packId) return [];
    if (!options?.force && !this.getSettings().sessiyaSurvivalMode) {
      return [];
    }

    const limit = Math.max(1, options?.limit ?? SESSIYA_CACHE_LIMIT);
    const startIndex = Math.max(0, options?.startIndex ?? 0);

    const toExamQuestion = (item: Question | ExamQuestion, idx: number): ExamQuestion | null => {
      if (!item) return null;
      if ('stem' in item) {
        const text = String(item.stem || '').trim();
        const opts = Array.isArray(item.options) ? item.options.map((o) => String(o)) : [];
        if (!text || opts.length < 2) return null;
        const cIdx = opts.indexOf(item.correctAnswer);
        return {
          id: item.id || `sessiya_q_${idx + 1}`,
          text,
          options: opts,
          correctIndex: cIdx >= 0 ? cIdx : 0,
          difficulty: 'orta',
          topic: null,
          source_platform: 'exam',
          createdAt: Date.now(),
          createdBy: 'offline-cache',
          timesUsed: 0,
          timesCorrect: 0,
          timesIncorrect: item.wrongCount || 0,
        };
      }
      const text = String(item.text || '').trim();
      const opts = Array.isArray(item.options) ? item.options.map((o) => String(o)) : [];
      if (!text || opts.length < 2) return null;
      const cIdx =
        typeof item.correctIndex === 'number' && item.correctIndex >= 0 && item.correctIndex < opts.length
          ? item.correctIndex
          : 0;
      return {
        ...item,
        id: item.id || `sessiya_q_${idx + 1}`,
        text,
        options: opts,
        correctIndex: cIdx,
        difficulty: item.difficulty || 'orta',
      };
    };

    const collected = new Map<string, ExamQuestion>();
    const addSource = (list: Array<Question | ExamQuestion>) => {
      list.forEach((raw, idx) => {
        const eq = toExamQuestion(raw, idx);
        if (!eq) return;
        const key = String(eq.id || eq.text.toLowerCase());
        if (!collected.has(key)) {
          collected.set(key, eq);
        }
      });
    };

    if (Array.isArray(options?.candidateQuestions) && options.candidateQuestions.length > 0) {
      addSource(options.candidateQuestions);
    }

    if (collected.size < limit) {
      const memQs = this.memoryData.questions[packId];
      if (Array.isArray(memQs) && memQs.length > 0) {
        addSource(memQs);
      }
    }

    if (collected.size < limit) {
      const pack = this.memoryData.packs.find((p) => p.id === packId);
      if (pack?.inputText) {
        addSource(parseQuestions(pack.inputText));
      }
    }

    if (collected.size < limit && !this.isDeviceOffline()) {
      try {
        const fetched = await this.getQuestions(packId);
        addSource(fetched);
      } catch {
        // Ignore network error during background pre-fetch
      }
    }

    const pool = Array.from(collected.values());
    if (pool.length === 0) return [];

    const safeStart = startIndex < pool.length ? startIndex : 0;
    let nextWindow = pool.slice(safeStart, safeStart + limit);
    if (nextWindow.length < limit && safeStart > 0) {
      nextWindow = [...nextWindow, ...pool.slice(0, Math.min(safeStart, limit - nextWindow.length))];
    }

    const studyQuestions: Question[] = nextWindow.map((eq, idx) => ({
      id: eq.id || `sessiya_q_${idx + 1}`,
      packId,
      stem: eq.text,
      options: eq.options,
      correctAnswer: eq.options[eq.correctIndex] ?? eq.options[0] ?? '',
      box: 1,
      leitnerBox: 1,
      wrongCount: eq.timesIncorrect || 0,
      lapseCount: eq.timesIncorrect || 0,
    }));

    const existingMap = this.readSessiyaCacheMap();
    existingMap[packId] = {
      packId,
      cachedAt: Date.now(),
      questions: nextWindow,
      studyQuestions,
    };

    // Keep at most SESSIYA_MAX_CACHED_DECKS most recent entries
    const sortedEntries = Object.entries(existingMap)
      .sort((a, b) => (b[1]?.cachedAt || 0) - (a[1]?.cachedAt || 0))
      .slice(0, SESSIYA_MAX_CACHED_DECKS);
    this.writeSessiyaCacheMap(Object.fromEntries(sortedEntries));

    return nextWindow;
  }

  async getPacks(): Promise<QuizPack[]> {
    const user = auth?.currentUser;
    if (user && db && !this.isDeviceOffline()) {
      try {
        const packsSnap = await this.withCloudTimeout(
          getDocs(collection(db, `users/${user.uid}/packs`))
        );
        const cloudPacks = packsSnap.docs.map(d => ({
          ...d.data(),
          id: d.id,
          createdAt: d.data().createdAt?.toMillis?.() || d.data().createdAt || Date.now(),
          lastStudied: d.data().lastStudied?.toMillis?.() || d.data().lastStudied || Date.now(),
        } as QuizPack));
        
        // Merge with local (prefer cloud for same IDs, but keep local-only)
        const localPacks = this.memoryData.packs;
        const merged = [...cloudPacks];
        localPacks.forEach(lp => {
          if (!merged.find(cp => cp.id === lp.id)) {
            merged.push(lp);
          }
        });
        
        const normalizedMap = new Map<string, QuizPack>();
        merged.forEach(p => {
          if (p?.id && !normalizedMap.has(p.id)) {
            normalizedMap.set(p.id, {
              ...p,
              questionCount: this.getPackQuestionCount(p),
            });
          }
        });
        const normalized = Array.from(normalizedMap.values());
        this.memoryData.packs = normalized;
        this.saveToLocalStorage();
        return normalized;
      } catch (e) {
        console.warn('Failed to fetch packs from cloud, using local', e);
      }
    }
    const localMap = new Map<string, QuizPack>();
    this.memoryData.packs.forEach(p => {
      if (p?.id && !localMap.has(p.id)) {
        localMap.set(p.id, {
          ...p,
          questionCount: this.getPackQuestionCount(p),
        });
      }
    });
    return Array.from(localMap.values());
  }

  async savePack(pack: QuizPack) {
    // Save locally first
    const index = this.memoryData.packs.findIndex(p => p.id === pack.id);
    if (index !== -1) {
      this.memoryData.packs[index] = pack;
    } else {
      this.memoryData.packs.unshift(pack);
    }
    this.saveToLocalStorage();
    this.emitDecksChangedEvent();

    // Sync to cloud if possible
    const user = auth?.currentUser;
    if (user && db) {
      try {
        await setDoc(doc(db, `users/${user.uid}/packs/${pack.id}`), {
          ...pack,
          lastUpdated: serverTimestamp()
        }, { merge: true });
      } catch (e) {
        console.error('Cloud save failed', e);
      }
    }
    this.emitHabitChangedEvent();
  }

  async deletePack(packId: string) {
    this.memoryData.packs = this.memoryData.packs.filter(p => p.id !== packId);
    delete this.memoryData.questions[packId];
    delete this.memoryData.packData[packId];
    this.saveToLocalStorage();
    this.emitDecksChangedEvent();

    const user = auth?.currentUser;
    if (user && db) {
      try {
        const batch = writeBatch(db);
        const packPath = `users/${user.uid}/packs/${packId}`;
        batch.delete(doc(db, packPath));
        // Note: Recursive delete for questions would need more logic or Cloud Function,
        // but for now we delete the main pack record.
        await batch.commit();
      } catch (e) {
        console.error('Cloud delete failed', e);
      }
    }
    this.emitHabitChangedEvent();
  }

  // --- Questions (Exam Mode) ---

  async getQuestions(packId: string): Promise<ExamQuestion[]> {
    const user = auth?.currentUser;
    if (user && db && !this.isDeviceOffline()) {
      try {
        const qSnap = await this.withCloudTimeout(
          getDocs(collection(db, `users/${user.uid}/packs/${packId}/questions`))
        );
        const cloudQs = qSnap.docs.map(d => ({ ...d.data(), id: d.id } as ExamQuestion));
        if (cloudQs.length > 0) {
          this.memoryData.questions[packId] = cloudQs;
          this.saveToLocalStorage();
          return cloudQs;
        }
      } catch (e) {
        console.warn("Cloud fetch questions failed, falling back to local/Sessiya cache", e);
      }
    }

    let local = this.memoryData.questions[packId] || [];

    if (local.length === 0) {
      const sessiyaCached = this.getSessiyaCachedQuestions(packId);
      if (sessiyaCached.length > 0) {
        local = sessiyaCached;
      }
    }

    if (local.length === 0) {
      const pack = this.memoryData.packs.find(p => p.id === packId);
      if (pack?.inputText) {
        local = parseQuestions(pack.inputText).map((pq, idx) => {
          const cIdx = pq.options.indexOf(pq.correctAnswer);
          return {
            id: pq.id || `local_hemis_${idx + 1}`,
            text: pq.stem,
            options: pq.options,
            correctIndex: cIdx >= 0 ? cIdx : 0,
            difficulty: 'orta',
            topic: null,
            source_platform: 'exam',
            createdAt: Date.now(),
            createdBy: 'local',
            timesUsed: 0,
            timesCorrect: 0,
            timesIncorrect: pq.wrongCount || 0,
          };
        });
      }
    }

    // Ensure all have unique IDs
    let changed = false;
    const seenIds = new Set<string>();
    local.forEach((q, idx) => {
      if (!q.id || seenIds.has(q.id)) {
        q.id = `${q.id || 'q'}_${idx}_${Math.random().toString(36).substring(2, 8)}`;
        changed = true;
      }
      seenIds.add(q.id);
    });
    if (changed && this.memoryData.questions[packId]?.length) this.saveToLocalStorage();
    return local;
  }

  async addQuestionsToPack(packId: string, questions: ExamQuestion[]) {
    if (!this.memoryData.questions[packId]) this.memoryData.questions[packId] = [];
    
    // Ensure all questions have IDs before processing
    const processedQuestions = questions.map(q => ({
      ...q,
      id: q.id || Math.random().toString(36).substring(2, 11)
    }));
    
    // Add only new questions or ensure we don't have duplicates by ID
    const existingIds = new Set(this.memoryData.questions[packId].map(q => q.id));
    const newQuestions = processedQuestions.filter(q => !existingIds.has(q.id));
    
    this.memoryData.questions[packId].push(...newQuestions);
    
    const pack = this.memoryData.packs.find(p => p.id === packId);
    if (pack) pack.questionCount = this.memoryData.questions[packId].length;
    
    this.saveToLocalStorage();
    this.emitDecksChangedEvent();

    const user = auth?.currentUser;
    if (user && db) {
      try {
        const batch = writeBatch(db);
        newQuestions.forEach(q => {
          const qRef = doc(db, `users/${user.uid}/packs/${packId}/questions/${q.id}`);
          batch.set(qRef, { ...q, createdAt: serverTimestamp() });
        });
        if (pack) {
          batch.set(doc(db, `users/${user.uid}/packs/${packId}`), { 
            questionCount: pack.questionCount,
            lastUpdated: serverTimestamp() 
          }, { merge: true });
        }
        await batch.commit();
      } catch (e) {
        console.error("Cloud add questions failed", e);
      }
    }
    this.emitHabitChangedEvent();
  }

  async updateQuestion(packId: string, question: ExamQuestion) {
    if (!question.id) return;
    
    const qs = this.memoryData.questions[packId] || [];
    const index = qs.findIndex(q => q.id === question.id);
    if (index !== -1) {
      qs[index] = { ...qs[index], ...question };
    }
    this.saveToLocalStorage();
    this.emitDecksChangedEvent();

    const user = auth?.currentUser;
    if (user && db) {
      try {
        await setDoc(doc(db, `users/${user.uid}/packs/${packId}/questions/${question.id}`), {
          ...question,
          lastUpdated: serverTimestamp()
        }, { merge: true });
      } catch (e) {
        console.error("Cloud update question failed", question.id, e);
      }
    }
    this.emitHabitChangedEvent();
  }

  async saveQuestions(packId: string, questions: ExamQuestion[]) {
    return this.addQuestionsToPack(packId, questions);
  }

  // --- Study Progress (Leitner + Cognitive ReviewState) ---

  private normalizeBox(val: unknown): 1 | 2 | 3 {
    const n = Number(val);
    if (n === 2) return 2;
    if (n === 3) return 3;
    return 1;
  }

  private normalizeConfidence(val: unknown): ConfidenceRating | undefined {
    if (val === 'guess' || val === 'unsure' || val === 'certain') return val;
    return undefined;
  }

  private normalizeReviewState(id: string, raw: any, packId?: string): ReviewState {
    const box = this.normalizeBox(raw?.leitnerBox ?? raw?.box ?? 1);
    const lapseCount = Math.max(0, Number(raw?.lapseCount ?? raw?.wrongCount ?? 0) || 0);
    const lastConfidence = this.normalizeConfidence(raw?.lastConfidence);
    const intervalHours =
      typeof raw?.intervalHours === 'number' && Number.isFinite(raw.intervalHours)
        ? raw.intervalHours
        : undefined;
    const nextReviewRaw = raw?.nextDueAt ?? raw?.nextReviewAt;
    const nextReviewAt =
      typeof nextReviewRaw === 'number' && Number.isFinite(nextReviewRaw)
        ? nextReviewRaw
        : undefined;
    const lastReviewedAt =
      typeof raw?.lastReviewedAt === 'number' && Number.isFinite(raw.lastReviewedAt)
        ? raw.lastReviewedAt
        : undefined;
    const rawHistory = Array.isArray(raw?.confidenceHistory) ? raw.confidenceHistory : [];
    const confidenceHistory: ConfidenceHistoryEntry[] | undefined =
      rawHistory.length > 0
        ? rawHistory
            .filter(
              (item: any) =>
                item &&
                (item.rating === 'guess' || item.rating === 'unsure' || item.rating === 'certain') &&
                typeof item.correct === 'boolean' &&
                typeof item.timestamp === 'number'
            )
            .slice(-10)
        : undefined;

    return {
      id: String(id),
      ...(packId ? { packId } : {}),
      box,
      leitnerBox: box,
      wrongCount: lapseCount,
      lapseCount,
      ...(lastConfidence ? { lastConfidence } : {}),
      ...(intervalHours !== undefined ? { intervalHours } : {}),
      ...(nextReviewAt !== undefined ? { nextReviewAt, nextDueAt: nextReviewAt } : {}),
      ...(lastReviewedAt !== undefined ? { lastReviewedAt } : {}),
      ...(confidenceHistory ? { confidenceHistory } : {}),
    };
  }

  private serializeReviewStateForCloud(id: string, raw: any): Record<string, any> {
    const normalized = this.normalizeReviewState(id, raw);
    const payload: Record<string, any> = {
      id: normalized.id,
      box: normalized.box,
      leitnerBox: normalized.leitnerBox,
      wrongCount: normalized.wrongCount,
      lapseCount: normalized.lapseCount,
    };
    if (normalized.lastConfidence) payload.lastConfidence = normalized.lastConfidence;
    if (normalized.intervalHours !== undefined) payload.intervalHours = normalized.intervalHours;
    if (normalized.nextReviewAt !== undefined) {
      payload.nextReviewAt = normalized.nextReviewAt;
      payload.nextDueAt = normalized.nextReviewAt;
    }
    if (normalized.lastReviewedAt !== undefined) payload.lastReviewedAt = normalized.lastReviewedAt;
    if (normalized.confidenceHistory && normalized.confidenceHistory.length > 0) {
      payload.confidenceHistory = normalized.confidenceHistory;
    }
    return payload;
  }

  private emitHabitChangedEvent() {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('masteryquiz:habit-changed'));
      } catch {}
    }
  }

  private emitDecksChangedEvent() {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('masteryquiz:decks-changed'));
      } catch {}
    }
  }

  async saveStudyState(packId: string, studyData: any) {
    const normalizedStates: [string, ReviewState][] = Array.isArray(studyData?.questionsState)
      ? studyData.questionsState.map(([id, state]: [string, any]) => [
          String(id),
          this.normalizeReviewState(String(id), state, packId),
        ])
      : [];

    const normalizedData = {
      questionsState: normalizedStates,
      setsMastery: Array.isArray(studyData?.setsMastery) ? studyData.setsMastery : [],
    };

    this.memoryData.packData[packId] = normalizedData;
    this.saveToLocalStorage();
    this.emitHabitChangedEvent();

    const user = auth?.currentUser;
    if (user && db) {
      const dataPath = `users/${user.uid}/packs/${packId}/data`;
      try {
        const batch = writeBatch(db);

        batch.set(doc(db, `${dataPath}/questions`), {
          states: normalizedStates.map(([id, state]) => this.serializeReviewStateForCloud(id, state)),
          lastUpdated: serverTimestamp(),
        });

        const setsMasteryObj: Record<string, any> = {};
        normalizedData.setsMastery.forEach(([key, val]: [number, any]) => {
          setsMasteryObj[key] = val;
        });
        batch.set(doc(db, `${dataPath}/sets`), {
          mastery: setsMasteryObj,
          lastUpdated: serverTimestamp(),
        });

        await batch.commit();
      } catch (e: any) {
        console.error('Cloud save study state failed', packId, e);
        if (e?.code === 'permission-denied') {
          handleFirestoreError(e, OperationType.WRITE, dataPath);
        }
      }
    }
  }

  async getStudyState(packId: string) {
    const user = auth?.currentUser;
    if (user && db && !this.isDeviceOffline()) {
      const dataPath = `users/${user.uid}/packs/${packId}/data`;
      try {
        const [qSnap, sSnap] = await this.withCloudTimeout(
          Promise.all([
            getDoc(doc(db, `${dataPath}/questions`)),
            getDoc(doc(db, `${dataPath}/sets`)),
          ])
        );

        if (qSnap.exists() || sSnap.exists()) {
          const qStates = qSnap.exists() ? qSnap.data().states || [] : [];
          const sMastery = sSnap.exists() ? sSnap.data().mastery || {} : {};

          const state = {
            questionsState: qStates.map((s: any) => [
              String(s.id),
              this.normalizeReviewState(String(s.id), s, packId),
            ]),
            setsMastery: Object.entries(sMastery).map(([k, v]) => [Number(k), v]),
          };

          this.memoryData.packData[packId] = state;
          this.saveToLocalStorage();
          return state;
        }
      } catch (e: any) {
        console.warn('Cloud get study state failed, falling back to local cache', packId, e);
        if (e?.code === 'permission-denied') {
          handleFirestoreError(e, OperationType.GET, dataPath);
        }
      }
    }

    const local = this.memoryData.packData[packId];
    if (!local) return null;
    return {
      questionsState: Array.isArray(local.questionsState)
        ? local.questionsState.map(([id, s]: [string, any]) => [
            String(id),
            this.normalizeReviewState(String(id), s, packId),
          ])
        : [],
      setsMastery: Array.isArray(local.setsMastery) ? local.setsMastery : [],
    };
  }

  async updateCardReviewState(packId: string, question: Question) {
    if (!packId || !question?.id) return;
    const existing = this.memoryData.packData[packId] || {
      questionsState: [],
      setsMastery: [],
    };

    const normalized = this.normalizeReviewState(question.id, {
      box: question.box,
      leitnerBox: question.leitnerBox ?? question.box,
      wrongCount: question.wrongCount,
      lapseCount: question.lapseCount ?? question.wrongCount,
      lastConfidence: question.lastConfidence,
      intervalHours: question.intervalHours,
      nextReviewAt: question.nextReviewAt,
      lastReviewedAt: question.lastReviewedAt,
      confidenceHistory: question.confidenceHistory,
    }, packId);

    const stateMap = new Map<string, ReviewState>(
      Array.isArray(existing.questionsState)
        ? existing.questionsState.map(([id, s]: [string, any]) => [
            String(id),
            this.normalizeReviewState(String(id), s, packId),
          ])
        : []
    );
    stateMap.set(question.id, normalized);

    const nextStudyData = {
      questionsState: Array.from(stateMap.entries()),
      setsMastery: Array.isArray(existing.setsMastery) ? existing.setsMastery : [],
    };

    this.memoryData.packData[packId] = nextStudyData;
    this.saveToLocalStorage();
    this.emitHabitChangedEvent();

    const user = auth?.currentUser;
    if (user && db) {
      const questionsDocPath = `users/${user.uid}/packs/${packId}/data/questions`;
      try {
        await setDoc(
          doc(db, questionsDocPath),
          {
            states: nextStudyData.questionsState.map(([id, state]) =>
              this.serializeReviewStateForCloud(id, state)
            ),
            lastUpdated: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (e: any) {
        console.error('Cloud update card review state failed', packId, question.id, e);
        if (e?.code === 'permission-denied') {
          handleFirestoreError(e, OperationType.WRITE, questionsDocPath);
        }
      }
    }
  }

  // --- Exam History ---

  async getExamHistory(): Promise<ExamHistory[]> {
    const user = auth?.currentUser;
    if (user && db) {
      try {
        const qSnap = await getDocs(query(collection(db, `users/${user.uid}/examHistory`), orderBy('createdAt', 'desc')));
        const cloudHistory = qSnap.docs.map(d => ({
          ...d.data(),
          id: d.id,
          createdAt: d.data().createdAt?.toMillis?.() || d.data().createdAt || Date.now()
        } as unknown as ExamHistory));
        
        if (cloudHistory.length > 0) {
          // Merge logic if needed, or just replace
          this.memoryData.examHistory = cloudHistory;
          this.saveToLocalStorage();
          return cloudHistory;
        }
      } catch (e) {
        console.error("Cloud get exam history failed", e);
      }
    }
    return this.memoryData.examHistory || [];
  }

  async getExamHistoryItem(id: string): Promise<ExamHistory | null> {
    const history = await this.getExamHistory();
    return history.find(h => h.id === id) || null;
  }

  async saveExamResult(result: ExamHistory) {
    const history = this.memoryData.examHistory;
    const index = history.findIndex(h => h.id === result.id);
    if (index > -1) history[index] = result;
    else history.unshift(result);
    
    this.saveToLocalStorage();

    const user = auth?.currentUser;
    if (user && db) {
      try {
        await setDoc(doc(db, `users/${user.uid}/examHistory/${result.id}`), {
          ...result,
          createdAt: serverTimestamp()
        }, { merge: true });
      } catch (e) {
        console.error("Cloud save exam result failed", result.id, e);
      }
    }
  }

  async saveQuestionsBatch(packId: string, questions: ExamQuestion[]) {
    // Update local memory
    this.memoryData.questions[packId] = [...questions];
    const pack = this.memoryData.packs.find(p => p.id === packId);
    if (pack) pack.questionCount = questions.length;
    this.saveToLocalStorage();
    this.emitDecksChangedEvent();

    const user = auth?.currentUser;
    if (user && db) {
      try {
        const batch = writeBatch(db);
        questions.forEach(q => {
          const qRef = doc(db, `users/${user.uid}/packs/${packId}/questions/${q.id}`);
          batch.set(qRef, { ...q, lastUpdated: serverTimestamp() }, { merge: true });
        });
        if (pack) {
          batch.set(doc(db, `users/${user.uid}/packs/${packId}`), { 
            questionCount: pack.questionCount,
            lastUpdated: serverTimestamp() 
          }, { merge: true });
        }
        await batch.commit();
      } catch (e) {
        console.error("Cloud batch save failed", e);
        throw e;
      }
    }
    this.emitHabitChangedEvent();
  }

  async getQuestionsByPack(packId: string): Promise<ExamQuestion[]> {
    return this.getQuestions(packId);
  }

  async deleteQuestion(packId: string, qId: string): Promise<void> {
    if (this.memoryData.questions[packId]) {
      this.memoryData.questions[packId] = this.memoryData.questions[packId].filter(q => q.id !== qId);
      const pack = this.memoryData.packs.find(p => p.id === packId);
      if (pack) {
        pack.questionCount = this.memoryData.questions[packId].length;
      }
      this.saveToLocalStorage();
      this.emitDecksChangedEvent();
    }

    const user = auth?.currentUser;
    if (user && db) {
      try {
        await deleteDoc(doc(db, `users/${user.uid}/packs/${packId}/questions/${qId}`));
      } catch (e) {
        console.error("Cloud delete question failed", qId, e);
      }
    }
    this.emitHabitChangedEvent();
  }

  async findWeakPackByExamId(examId: string): Promise<QuizPack | null> {
    const packs = await this.getPacks();
    return packs.find(p => (p as any).examId === examId) || null;
  }

  // --- Unified Loading for Study Mode ---
  async loadAllQuestionsForStudy(packId: string): Promise<Question[]> {
    const discreteQs = await this.getQuestions(packId);
    const questions: Question[] = [];

    discreteQs.forEach((eq: ExamQuestion) => {
      questions.push({
        id: eq.id || Math.random().toString(36).substring(2, 11),
        packId,
        stem: eq.text,
        options: eq.options,
        correctAnswer: eq.options[eq.correctIndex] ?? eq.options[0] ?? '',
        box: 1,
        leitnerBox: 1,
        wrongCount: eq.timesIncorrect || 0,
        lapseCount: eq.timesIncorrect || 0,
      });
    });

    if (questions.length === 0) {
      return this.getSessiyaCachedStudyQuestions(packId);
    }

    return questions;
  }

  /**
   * Queries local & Firestore ReviewState records across all user packs and
   * returns "Leech" cards where lapseCount >= 2 OR leitnerBox === 1.
   */
  async getMistakeClinicCards(): Promise<
    Array<{
      packId: string;
      packName: string;
      question: Question;
      reviewState: ReviewState;
    }>
  > {
    const packs = await this.getPacks();
    const results: Array<{
      packId: string;
      packName: string;
      question: Question;
      reviewState: ReviewState;
    }> = [];

    const packEntries = await Promise.all(
      packs.map(async (pack) => {
        const [studyState, discreteQs] = await Promise.all([
          this.getStudyState(pack.id),
          this.loadAllQuestionsForStudy(pack.id),
        ]);
        return { pack, studyState, discreteQs };
      })
    );

    const seenKeys = new Set<string>();

    for (const { pack, studyState, discreteQs } of packEntries) {
      const parsedFromText = pack.inputText ? parseQuestions(pack.inputText) : [];
      const questionMap = new Map<string, Question>();

      discreteQs.forEach((q) => {
        questionMap.set(q.id, { ...q, packId: pack.id, packName: pack.name });
      });

      parsedFromText.forEach((pq) => {
        const stemKey = pq.stem.trim().toLowerCase();
        const exists = Array.from(questionMap.values()).some(
          (v) => v.stem.trim().toLowerCase() === stemKey
        );
        if (!exists) {
          questionMap.set(pq.id, { ...pq, packId: pack.id, packName: pack.name });
        }
      });

      const stateMap = new Map<string, ReviewState>();
      if (Array.isArray(studyState?.questionsState)) {
        studyState.questionsState.forEach(([id, rawState]: [string, any]) => {
          stateMap.set(String(id), this.normalizeReviewState(String(id), rawState, pack.id));
        });
      }

      for (const question of questionMap.values()) {
        const state = stateMap.get(question.id);
        const effectiveState =
          state ||
          (question.wrongCount >= 2 || pack.isWeakPack
            ? this.normalizeReviewState(
                question.id,
                {
                  box: 1,
                  leitnerBox: 1,
                  wrongCount: question.wrongCount,
                  lapseCount: question.lapseCount ?? question.wrongCount,
                },
                pack.id
              )
            : null);

        if (!effectiveState) continue;

        const isLeech =
          effectiveState.lapseCount >= 2 || effectiveState.leitnerBox === 1;
        if (!isLeech) continue;

        const dedupeKey = `${pack.id}:${question.id}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        const hydratedQuestion: Question = {
          ...question,
          packId: pack.id,
          packName: pack.name,
          box: effectiveState.box,
          leitnerBox: effectiveState.leitnerBox,
          wrongCount: effectiveState.wrongCount,
          lapseCount: effectiveState.lapseCount,
          lastConfidence: effectiveState.lastConfidence,
          intervalHours: effectiveState.intervalHours,
          nextReviewAt: effectiveState.nextReviewAt,
          lastReviewedAt: effectiveState.lastReviewedAt,
          confidenceHistory: effectiveState.confidenceHistory,
        };

        results.push({
          packId: pack.id,
          packName: pack.name,
          question: hydratedQuestion,
          reviewState: effectiveState,
        });
      }
    }

    // Prioritize high-lapse cards and overconfident ("certain" misses) cards first
    results.sort((a, b) => {
      const lapseDiff = b.reviewState.lapseCount - a.reviewState.lapseCount;
      if (lapseDiff !== 0) return lapseDiff;
      const aHyper = a.reviewState.lastConfidence === 'certain' ? 1 : 0;
      const bHyper = b.reviewState.lastConfidence === 'certain' ? 1 : 0;
      if (bHyper !== aHyper) return bHyper - aHyper;
      return a.reviewState.leitnerBox - b.reviewState.leitnerBox;
    });

    return results;
  }

  // --- Sync & Auth ---

  async syncToCloud() {
    if (!auth?.currentUser || !db) return false;
    const user = auth.currentUser;
    const data = this.memoryData;

    try {
      const batch = writeBatch(db);
      
      // Sync packs & questions & progress
      for (const pack of data.packs) {
        const packPath = `users/${user.uid}/packs/${pack.id}`;
        batch.set(doc(db, packPath), { ...pack, lastUpdated: serverTimestamp() }, { merge: true });
        
        const qs = data.questions[pack.id] || [];
        qs.forEach(q => {
          const qId = q.id || Math.random().toString(36).substring(2, 11);
          const qRef = doc(db, `${packPath}/questions/${qId}`);
          batch.set(qRef, { ...q, id: qId, createdAt: serverTimestamp() }, { merge: true });
        });

        const study = data.packData[pack.id];
        if (study) {
          const dataPath = `${packPath}/data`;
          batch.set(doc(db, `${dataPath}/questions`), {
            states: study.questionsState.map(([id, state]: [string, any]) =>
              this.serializeReviewStateForCloud(String(id), state)
            ),
            lastUpdated: serverTimestamp(),
          });
          const setsMasteryObj: Record<string, any> = {};
          study.setsMastery.forEach(([key, val]: [number, any]) => {
            setsMasteryObj[key] = val;
          });
          batch.set(doc(db, `${dataPath}/sets`), { mastery: setsMasteryObj, lastUpdated: serverTimestamp() });
        }
      }

      // Sync exam history
      for (const history of data.examHistory) {
        const hRef = history.id
          ? doc(db, `users/${user.uid}/examHistory/${history.id}`)
          : doc(collection(db, `users/${user.uid}/examHistory`));
        batch.set(hRef, { ...history, createdAt: serverTimestamp() }, { merge: true });
      }

      await batch.commit();
      this.memoryData.settings.lastSynced = Date.now();
      this.saveToLocalStorage();
      return true;
    } catch (e) {
      console.error('Sync failed', e);
      return false;
    }
  }

  /**
   * Gather and sanitize all questions (ExamQuestion + HEMIS inputText) for ephemeral Redis sharing.
   * Works for both Guest / Local and signed-in users without authentication.
   */
  async prepareDeckSharePayload(
    pack: QuizPack,
    includeLeitnerMeta = false
  ): Promise<{
    id: string;
    name: string;
    color: string;
    setSize: number;
    questionCount: number;
    questions: Array<{
      id: string;
      text: string;
      options: string[];
      correctIndex: number;
      difficulty: 'oson' | 'orta' | 'qiyin';
      topic: string | null;
      box?: 1 | 2 | 3;
      nextDueAt?: number;
      explanation?: string;
    }>;
  }> {
    const discreteQs = await this.getQuestions(pack.id);
    const packState = includeLeitnerMeta ? this.memoryData.packData?.[pack.id] : undefined;
    const stateMap = new Map<string, any>(
      Array.isArray(packState?.questionsState) ? packState.questionsState : []
    );

    const mergedByStem = new Map<
      string,
      {
        id: string;
        text: string;
        options: string[];
        correctIndex: number;
        difficulty: 'oson' | 'orta' | 'qiyin';
        topic: string | null;
        box?: 1 | 2 | 3;
        nextDueAt?: number;
        explanation?: string;
      }
    >();

    discreteQs.forEach((eq, idx) => {
      const text = String(eq.text || '').trim();
      const options = Array.isArray(eq.options) ? eq.options.map((o) => String(o)) : [];
      if (!text || options.length < 2) return;
      const key = text.toLowerCase();
      if (mergedByStem.has(key)) return;
      const safeIndex =
        typeof eq.correctIndex === 'number' &&
        eq.correctIndex >= 0 &&
        eq.correctIndex < options.length
          ? eq.correctIndex
          : 0;
      const stateEntry = stateMap.get(String(eq.id || ''));
      const box = includeLeitnerMeta
        ? this.normalizeBox(stateEntry?.leitnerBox ?? stateEntry?.box ?? 1)
        : undefined;
      const rawNextDue = Number(stateEntry?.nextDueAt ?? stateEntry?.nextReviewAt);
      const nextDueAt =
        includeLeitnerMeta && Number.isFinite(rawNextDue) && rawNextDue > 0
          ? Math.round(rawNextDue)
          : undefined;
      const rawExplanation =
        typeof eq.sourceSnippet === 'string' && eq.sourceSnippet.trim()
          ? eq.sourceSnippet.trim().slice(0, 200)
          : undefined;

      mergedByStem.set(key, {
        id: String(eq.id || `q_${idx + 1}`),
        text,
        options,
        correctIndex: safeIndex,
        difficulty:
          eq.difficulty === 'oson' || eq.difficulty === 'orta' || eq.difficulty === 'qiyin'
            ? eq.difficulty
            : 'orta',
        topic: typeof eq.topic === 'string' && eq.topic.trim() ? eq.topic.trim() : null,
        ...(includeLeitnerMeta && box ? { box } : {}),
        ...(includeLeitnerMeta && nextDueAt ? { nextDueAt } : {}),
        ...(rawExplanation ? { explanation: rawExplanation } : {}),
      });
    });

    if (pack.inputText) {
      const parsed = parseQuestions(pack.inputText);
      parsed.forEach((pq, idx) => {
        const text = String(pq.stem || '').trim();
        const options = Array.isArray(pq.options) ? pq.options.map((o) => String(o)) : [];
        if (!text || options.length < 2) return;
        const key = text.toLowerCase();
        if (mergedByStem.has(key)) return;
        const cIdx = options.indexOf(pq.correctAnswer);
        const qId = String(pq.id || `hemis_${idx + 1}`);
        const stateEntry = stateMap.get(qId);
        const box = includeLeitnerMeta
          ? this.normalizeBox(stateEntry?.leitnerBox ?? stateEntry?.box ?? 1)
          : undefined;
        const rawNextDue = Number(stateEntry?.nextDueAt ?? stateEntry?.nextReviewAt);
        const nextDueAt =
          includeLeitnerMeta && Number.isFinite(rawNextDue) && rawNextDue > 0
            ? Math.round(rawNextDue)
            : undefined;

        mergedByStem.set(key, {
          id: qId,
          text,
          options,
          correctIndex: cIdx >= 0 ? cIdx : 0,
          difficulty: 'orta',
          topic: null,
          ...(includeLeitnerMeta && box ? { box } : {}),
          ...(includeLeitnerMeta && nextDueAt ? { nextDueAt } : {}),
        });
      });
    }

    const questions = Array.from(mergedByStem.values()).slice(0, 500);
    return {
      id: pack.id,
      name: (pack.name || 'Quiz Deck').trim().slice(0, 160) || 'Quiz Deck',
      color: (pack.color || 'indigo').trim().slice(0, 32) || 'indigo',
      setSize: Math.min(100, Math.max(5, Number(pack.setSize) || 20)),
      questionCount: questions.length,
      questions,
    };
  }

  async attachShareIdToPack(packId: string, shareId: string) {
    const cleanShareId = typeof shareId === 'string' ? shareId.trim() : '';
    if (!packId || !cleanShareId) return;
    const pack = this.memoryData.packs.find((p) => p.id === packId);
    if (!pack) return;
    (pack as any).sharedId = cleanShareId;
    this.saveToLocalStorage();
    this.emitDecksChangedEvent();
  }

  async getSyncableDecks(includeCloud = false) {
    const rawPacks =
      includeCloud || this.memoryData.packs.length === 0
        ? await this.getPacks()
        : [...this.memoryData.packs];
    const dedupedMap = new Map<string, QuizPack>();
    rawPacks.forEach((p) => {
      if (p?.id && !dedupedMap.has(p.id)) {
        dedupedMap.set(p.id, p);
      }
    });

    const sorted = Array.from(dedupedMap.values())
      .sort((a, b) => (b.lastStudied || b.createdAt || 0) - (a.lastStudied || a.createdAt || 0))
      .slice(0, 50);

    const payloads = [];
    let approxBytes = 2;
    const MAX_BYTES = 380 * 1024;

    for (const pack of sorted) {
      try {
        const prepared = await this.prepareDeckSharePayload(pack, true);
        const shareId =
          typeof (pack as any).sharedId === 'string' && (pack as any).sharedId.trim()
            ? String((pack as any).sharedId).trim()
            : undefined;
        const lastStudied = pack.lastStudied || pack.createdAt || 0;

        const fullPayload = {
          ...prepared,
          title: prepared.name,
          lastStudied,
          ...(shareId ? { shareId } : {}),
        };

        const fallbackMeta = {
          id: pack.id,
          name: prepared.name,
          title: prepared.name,
          color: prepared.color,
          setSize: prepared.setSize,
          questionCount: Math.max(prepared.questionCount, this.getPackQuestionCount(pack)),
          lastStudied,
          ...(shareId ? { shareId } : {}),
          questions: [] as typeof prepared.questions,
        };

        if (prepared.questions.length > 0) {
          const fullSize = JSON.stringify(fullPayload).length;
          if (approxBytes + fullSize <= MAX_BYTES) {
            payloads.push(fullPayload);
            approxBytes += fullSize;
            continue;
          }
        }

        const metaSize = JSON.stringify(fallbackMeta).length;
        if (approxBytes + metaSize <= MAX_BYTES) {
          payloads.push(fallbackMeta);
          approxBytes += metaSize;
        }
      } catch {
        // Ignore pack sync error for individual corrupted pack
      }
    }

    return payloads;
  }

  /**
   * Save a shared deck fetched from /api/share/:id into local packs (and user cloud if signed in).
   * Works seamlessly with zero login required.
   */
  async saveSharedDeckLocally(sharedDeck: {
    id?: string;
    shareId?: string;
    name: string;
    color?: string;
    setSize?: number;
    questions: Array<{
      id?: string;
      text: string;
      options: string[];
      correctIndex?: number;
      difficulty?: 'oson' | 'orta' | 'qiyin';
      topic?: string | null;
      explanation?: string;
      sourceSnippet?: string;
      sourceReference?: string;
    }>;
  }): Promise<{ pack: QuizPack; questions: ExamQuestion[]; alreadyExists: boolean }> {
    const normalizedName =
      String(sharedDeck.name || 'Shared Quiz').trim().slice(0, 160) || 'Shared Quiz';
    const normalizedNameLower = normalizedName.toLowerCase();
    const sourceDeckId = typeof sharedDeck.id === 'string' ? sharedDeck.id.trim() : '';
    const shareId = typeof sharedDeck.shareId === 'string' ? sharedDeck.shareId.trim() : '';

    const existingPacks = await this.getPacks();
    const existingPack = existingPacks.find((p) => {
      if (sourceDeckId && p.id === sourceDeckId) return true;
      if (shareId && (p as any).sharedId === shareId) return true;
      return (p.name || '').trim().toLowerCase() === normalizedNameLower;
    });

    if (existingPack) {
      return { pack: existingPack, questions: [], alreadyExists: true };
    }

    const rawQuestions = Array.isArray(sharedDeck?.questions) ? sharedDeck.questions : [];
    const importedQuestions: ExamQuestion[] = rawQuestions
      .filter((q) => q && typeof q.text === 'string' && Array.isArray(q.options) && q.options.length >= 2)
      .map((q, idx) => {
        const snippet =
          typeof q.sourceSnippet === 'string' && q.sourceSnippet.trim()
            ? q.sourceSnippet.trim()
            : typeof q.explanation === 'string' && q.explanation.trim()
              ? q.explanation.trim()
              : undefined;
        const ref =
          typeof q.sourceReference === 'string' && q.sourceReference.trim()
            ? q.sourceReference.trim()
            : undefined;
        return {
          id: String(q.id || `shared_q_${idx + 1}`),
          text: String(q.text),
          options: q.options.map((opt) => String(opt)),
          correctIndex:
            typeof q.correctIndex === 'number' &&
            q.correctIndex >= 0 &&
            q.correctIndex < q.options.length
              ? q.correctIndex
              : 0,
          difficulty:
            q.difficulty === 'oson' || q.difficulty === 'orta' || q.difficulty === 'qiyin'
              ? q.difficulty
              : 'orta',
          topic: typeof q.topic === 'string' ? q.topic : null,
          ...(snippet ? { sourceSnippet: snippet } : {}),
          ...(ref ? { sourceReference: ref } : {}),
          source_platform: 'exam',
          createdAt: Date.now(),
          createdBy: 'shared',
          timesUsed: 0,
          timesCorrect: 0,
          timesIncorrect: 0,
          origin: 'hemis-import',
        };
      });

    if (importedQuestions.length === 0) {
      throw new Error('EMPTY_DECK');
    }

    const packId = Math.random().toString(36).substring(2, 11);
    const savedPack: QuizPack & { sharedId?: string } = {
      id: packId,
      ...(shareId ? { sharedId: shareId } : {}),
      name: normalizedName,
      color: String(sharedDeck.color || 'indigo').trim().slice(0, 32) || 'indigo',
      createdAt: Date.now(),
      lastStudied: Date.now(),
      deleteAt: null,
      questionCount: importedQuestions.length,
      setSize: Math.min(100, Math.max(5, Number(sharedDeck.setSize) || 20)),
      inputText: '',
    };

    await this.savePack(savedPack);
    await this.saveQuestionsBatch(savedPack.id, importedQuestions);

    return { pack: savedPack, questions: importedQuestions, alreadyExists: false };
  }

  // --- Settings & Daily Study Goal ---
  getSettings(): AppSettings {
    return { ...DEFAULT_SETTINGS, ...this.memoryData.settings };
  }

  updateSettings(updates: Partial<AppSettings>) {
    const sanitized: Partial<AppSettings> = { ...updates };
    if (updates.currentGpa !== undefined) {
      sanitized.currentGpa = clampGpa(updates.currentGpa, this.memoryData.settings.currentGpa);
    }
    if (updates.subjectCount !== undefined) {
      sanitized.subjectCount = clampSubjectCount(updates.subjectCount, this.memoryData.settings.subjectCount);
    }
    this.memoryData.settings = { ...DEFAULT_SETTINGS, ...this.memoryData.settings, ...sanitized };
    if (typeof updates.dailyQuestionTarget === 'number') {
      this.normalizeDailyProgress();
    }
    this.saveToLocalStorage();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('masteryquiz:settings-changed'));
    }
  }

  async saveUserReminderProfile(updates: {
    dailyReminderEnabled?: boolean;
    dailyReminderTime?: string;
    timezoneOffsetMinutes?: number;
  }) {
    const user = auth?.currentUser;
    if (!user || !db) return;
    const settings = this.getSettings();
    const userDocPath = `users/${user.uid}`;
    try {
      await setDoc(
        doc(db, userDocPath),
        {
          email: user.email || '',
          reminderEnabled:
            typeof updates.dailyReminderEnabled === 'boolean'
              ? updates.dailyReminderEnabled
              : settings.dailyReminderEnabled,
          preferredReminderTime: updates.dailyReminderTime || settings.dailyReminderTime,
          timezoneOffsetMinutes:
            typeof updates.timezoneOffsetMinutes === 'number'
              ? updates.timezoneOffsetMinutes
              : settings.timezoneOffsetMinutes,
          language: settings.language,
          lastUpdated: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (e: any) {
      console.warn('Cloud save reminder profile failed', e);
      if (e?.code === 'permission-denied') {
        handleFirestoreError(e, OperationType.WRITE, userDocPath);
      }
    }
  }

  async getDueCardsSummary(includeCloud = false): Promise<{
    dueTimestamps: number[];
    totalTrackedCards: number;
    dueTodayCount: number;
  }> {
    if (includeCloud && auth?.currentUser && db) {
      try {
        const packs = await this.getPacks();
        await Promise.all(packs.map((pack) => this.getStudyState(pack.id)));
      } catch {}
    }

    const dueTimestamps: number[] = [];
    let totalTrackedCards = 0;
    const seen = new Set<string>();

    Object.entries(this.memoryData.packData || {}).forEach(([packId, packState]) => {
      const qStates = Array.isArray(packState?.questionsState) ? packState.questionsState : [];
      qStates.forEach(([qId, rawState]: [string, any]) => {
        const dedupeKey = `${packId}:${qId}`;
        if (seen.has(dedupeKey)) return;
        seen.add(dedupeKey);
        totalTrackedCards += 1;
        const nextDue = Number(rawState?.nextDueAt ?? rawState?.nextReviewAt);
        if (Number.isFinite(nextDue) && nextDue > 0 && dueTimestamps.length < 2000) {
          dueTimestamps.push(Math.round(nextDue));
        }
      });
    });

    dueTimestamps.sort((a, b) => a - b);

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const endOfTodayMs = endOfToday.getTime();
    const dueTodayCount = dueTimestamps.filter((ts) => ts <= endOfTodayMs).length;

    return { dueTimestamps, totalTrackedCards, dueTodayCount };
  }

  private normalizeDailyProgress(tipCount = 6): boolean {
    const today = getLocalDateKey();
    const yesterday = getPreviousLocalDateKey();
    const target = Math.max(1, this.getSettings().dailyQuestionTarget || 20);
    const current: DailyProgress = {
      ...createDefaultDailyProgress(),
      ...(this.memoryData.dailyProgress || {})
    };

    let changed = !this.memoryData.dailyProgress;

    if (current.todayDate !== today) {
      if (current.lastGoalMetDate !== yesterday && current.lastGoalMetDate !== today) {
        current.streakDays = 0;
      }
      current.todayAnswered = 0;
      current.todayDate = today;
      current.tipIndex = (current.tipIndex + 1) % Math.max(1, tipCount);
      changed = true;
    } else if (
      current.lastGoalMetDate &&
      current.lastGoalMetDate !== today &&
      current.lastGoalMetDate !== yesterday &&
      current.streakDays !== 0
    ) {
      current.streakDays = 0;
      changed = true;
    }

    if (current.todayAnswered >= target && current.lastGoalMetDate !== today) {
      current.streakDays = current.lastGoalMetDate === yesterday ? current.streakDays + 1 : Math.max(1, current.streakDays + 1);
      current.lastGoalMetDate = today;
      changed = true;
    }

    this.memoryData.dailyProgress = current;
    return changed;
  }

  getDailyProgress(): DailyProgress {
    const changed = this.normalizeDailyProgress();
    if (changed) {
      try {
        this.saveToLocalStorage();
      } catch {}
    }
    return { ...this.memoryData.dailyProgress };
  }

  recordAnsweredQuestions(count: number): DailyProgress {
    this.normalizeDailyProgress();
    if (count > 0) {
      const today = getLocalDateKey();
      const yesterday = getPreviousLocalDateKey();
      const target = Math.max(1, this.getSettings().dailyQuestionTarget || 20);
      const current = this.memoryData.dailyProgress;
      current.todayAnswered += count;

      if (current.todayAnswered >= target && current.lastGoalMetDate !== today) {
        current.streakDays = current.lastGoalMetDate === yesterday ? current.streakDays + 1 : 1;
        current.lastGoalMetDate = today;
      }
      try {
        this.saveToLocalStorage();
      } catch {}
    }
    return { ...this.memoryData.dailyProgress };
  }

  rotateStudyTip(totalTips: number): DailyProgress {
    this.normalizeDailyProgress(totalTips);
    const safeTotal = Math.max(1, totalTips);
    this.memoryData.dailyProgress.tipIndex = (this.memoryData.dailyProgress.tipIndex + 1) % safeTotal;
    try {
      this.saveToLocalStorage();
    } catch {}
    return { ...this.memoryData.dailyProgress };
  }

  clearGuestCache() {
    this.memoryData = createDefaultData();
    this.sessiyaCacheMemory = {};
    storageDebounce.cancel(STORAGE_KEY);
    storageDebounce.cancel(SESSIYA_CACHE_STORAGE_KEY);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(SESSIYA_CACHE_STORAGE_KEY);
    } catch (e) {
      console.error('Failed to clear cache', e);
    }
  }

  getStorageStats() {
    let sizeBytes = 0;
    try {
      storageDebounce.flush(STORAGE_KEY);
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      sizeBytes = raw.length * 2;
    } catch {}
    const totalPacks = this.memoryData.packs.length;
    const totalQuestions = this.memoryData.packs.reduce((acc, p) => acc + (p.questionCount || 0), 0);
    return {
      totalPacks,
      totalQuestions,
      sizeBytes
    };
  }
}

export const triggerFeedback = (type: 'success' | 'error' | 'click' = 'click') => {
  try {
    const settings = dataService.getSettings();
    if (settings.hapticsEnabled) {
      if (isRunningInTelegram()) {
        triggerHaptic(type === 'click' ? 'light' : type);
      } else if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(type === 'error' ? [30, 40, 30] : 15);
      }
    }
    if (settings.soundEnabled && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;
        if (type === 'success') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(523.25, now);
          osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.1);
          gain.gain.setValueAtTime(0.08, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.2);
        } else if (type === 'error') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.exponentialRampToValueAtTime(160, now + 0.15);
          gain.gain.setValueAtTime(0.09, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
          osc.start(now);
          osc.stop(now + 0.2);
        } else {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(440, now);
          gain.gain.setValueAtTime(0.04, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
          osc.start(now);
          osc.stop(now + 0.05);
        }
      }
    }
  } catch {}
};

export function getFlaggedQuestions(): FlaggedQuestionEntry[] {
  try {
    const raw = localStorage.getItem(FLAGGED_QUESTIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is FlaggedQuestionEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.reason === 'string')
    );
  } catch {
    return [];
  }
}

export function saveFlaggedQuestion(
  entry: Omit<FlaggedQuestionEntry, 'timestamp'> & { timestamp?: number }
): FlaggedQuestionEntry[] {
  const existing = getFlaggedQuestions();
  const nextEntry: FlaggedQuestionEntry = {
    id: String(entry.id),
    reason: String(entry.reason),
    timestamp: typeof entry.timestamp === 'number' ? entry.timestamp : Date.now(),
  };
  const nextList = [
    ...existing.filter((item) => item.id !== nextEntry.id),
    nextEntry,
  ];
  try {
    localStorage.setItem(FLAGGED_QUESTIONS_STORAGE_KEY, JSON.stringify(nextList));
  } catch (e) {
    console.error('Failed to save flagged question', e);
  }
  return nextList;
}

export const dataService = new DataService();
