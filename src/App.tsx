/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useMemo, useCallback, lazy, Suspense, Component, ErrorInfo, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Loader2,
  RefreshCcw,
  Check,
  Cloud,
  CloudOff,
  X,
  Sun,
  Moon,
  Monitor,
  Send,
  Clock,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { Question, QuizSet, QuizSession, QuizPack, SyncStatus } from './types';
import { parseQuestions, splitIntoSets } from './utils';
import { auth } from './lib/firebase';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut, User } from 'firebase/auth';
import { dataService } from './services/dataService';

// Import views
const PortalPage = lazy(() => import('./components/views/PortalPage'));
const ExamDashboard = lazy(() => import('./components/views/ExamDashboard'));
const ExamScreen = lazy(() => import('./components/views/ExamScreen'));
const ExamResults = lazy(() => import('./components/views/ExamResults'));
const MistakeClinicView = lazy(() => import('./components/views/MistakeClinicView'));
const SharePreviewView = lazy(() => import('./components/views/SharePreviewView'));
const AboutHelpView = lazy(() => import('./components/views/AboutHelpView'));
import LandingView from './components/views/LandingView';
import SelectionView from './components/views/SelectionView';
import QuizView from './components/views/QuizView';
import SummaryView from './components/views/SummaryView';
import VictoryView from './components/views/VictoryView';
import PacksView from './components/views/PacksView';
const PackModal = lazy(() => import('./components/modals/PackModal'));
const ConfirmModal = lazy(() => import('./components/modals/ConfirmModal'));
const MigrationModal = lazy(() => import('./components/modals/MigrationModal'));
const SettingsModal = lazy(() => import('./components/modals/SettingsModal'));
const HelpModal = lazy(() => import('./components/modals/HelpModal'));
const ShareModal = lazy(() => import('./components/modals/ShareModal'));
import type { ShareModalData } from './components/modals/ShareModal';
const WhatsNewModal = lazy(() => import('./components/modals/WhatsNewModal'));
import {
  fetchLatestNews,
  getLastSeenNewsId,
  useLatestNews,
} from './services/newsService';

import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { TelegramProvider, useTelegram, useTelegramOptional } from './context/TelegramContext';
import { BackButton } from './components/navigation/BackButton';
import { Breadcrumb } from './components/navigation/Breadcrumb';
import { AdaptiveNav } from './components/navigation/AdaptiveNav';
import { M3Button, M3Dialog, M3Snackbar } from './components/m3/M3Primitives';
import M3LazyFallback from './components/m3/M3LazyFallback';
import { LanguageSwitcher } from './components/m3/LanguageSwitcher';
import {
  createShareSession,
  getTelegramInitData,
  getTelegramStartParam,
  parseTelegramStartTarget,
} from './services/telegramService';
import { scheduleDecksSync, scheduleHabitSync, syncDecksToTelegram } from './services/habitSyncService';
import { registerConfirmDialogHandler, WebViewConfirmOptions } from './utils/webViewDialogs';

function AppContent() {
  const { state: navState, push, pop, replace, reset } = useNavigation();
  const { themeMode, cycleThemeMode } = useTheme();
  const { t } = useLanguage();
  const { tg, isTelegram, hasInitData, isReady, viewportStableHeight, triggerHaptic } =
    useTelegram();
  const currentEntry = navState.stack[navState.stack.length - 1];

  const location = useLocation();
  const navigate = useNavigate();
  const [packs, setPacks] = useState<QuizPack[]>([]);
  const [activePack, setActivePack] = useState<QuizPack | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');

  const [inputText, setInputText] = useState('');
  const [allQuestions, setAllQuestions] = useState<Question[]>([]);
  const [setSize, setSetSize] = useState(20);
  const [activeSet, setActiveSet] = useState<QuizSet | null>(null);
  const [session, setSession] = useState<QuizSession | null>(null);
  const [drillSession, setDrillSession] = useState<QuizSession | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showSyncSuccess, setShowSyncSuccess] = useState(false);
  const [showBenefitsModal, setShowBenefitsModal] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const hasCheckedWhatsNewRef = useRef(false);
  const { unreadCount: unreadNewsCount } = useLatestNews();

  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState(0);
  const [parseError, setParseError] = useState<string | null>(null);

  const [setsMastery, setSetsMastery] = useState<Map<number, { bestRounds: number; lastMastered: number }>>(new Map());

  const [showPackModal, setShowPackModal] = useState(false);
  const [editingPack, setEditingPack] = useState<QuizPack | null>(null);
  const [deletingPack, setDeletingPack] = useState<QuizPack | null>(null);
  const [showMigrationModal, setShowMigrationModal] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [guestStats, setGuestStats] = useState({ packCount: 0, questionCount: 0 });
  const [sharedPreviewDeck, setSharedPreviewDeck] = useState<{
    id?: string;
    shareId?: string;
    name: string;
    color?: string;
    setSize?: number;
    questionCount?: number;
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
  } | null>(null);
  const [isSavingSharedDeck, setIsSavingSharedDeck] = useState(false);
  const [showExpiredShareDialog, setShowExpiredShareDialog] = useState(false);
  const [shareModalData, setShareModalData] = useState<ShareModalData | null>(null);
  const [pendingAiDraftText, setPendingAiDraftText] = useState('');
  const [appNotice, setAppNotice] = useState<{
    message: string;
    tone: 'success' | 'error' | 'default';
  } | null>(null);
  const appNoticeTimerRef = useRef<number | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    options: WebViewConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);
  const prevAuthUserRef = useRef<User | null>(null);

  const showNotice = useCallback(
    (message: string, tone: 'success' | 'error' | 'default' = 'default', duration = 3000) => {
      if (appNoticeTimerRef.current) window.clearTimeout(appNoticeTimerRef.current);
      setAppNotice({ message, tone });
      appNoticeTimerRef.current = window.setTimeout(() => setAppNotice(null), duration);
    },
    []
  );

  useEffect(() => {
    registerConfirmDialogHandler((options) => {
      return new Promise<boolean>((resolve) => {
        setPendingConfirm((prev) => {
          prev?.resolve(false);
          return { options, resolve };
        });
      });
    });
    return () => {
      registerConfirmDialogHandler(null);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (appNoticeTimerRef.current) window.clearTimeout(appNoticeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (hasCheckedWhatsNewRef.current || isAuthLoading) return;
    if (location.pathname.startsWith('/share/') || sharedPreviewDeck) return;
    let active = true;
    fetchLatestNews()
      .then(({ items }) => {
        if (!active || hasCheckedWhatsNewRef.current) return;
        hasCheckedWhatsNewRef.current = true;
        const latestId = items[0]?.id;
        if (latestId && latestId !== getLastSeenNewsId()) {
          setShowWhatsNew(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthLoading, location.pathname, sharedPreviewDeck]);

  // Derived Sets (Memoized)
  const sets = useMemo(() => {
    const rawSets = splitIntoSets(allQuestions, setSize);
    return rawSets.map((s) => ({
      ...s,
      mastery: setsMastery.get(s.id),
    }));
  }, [allQuestions, setSize, setsMastery]);

  const loadInitialData = useCallback(async (_force = false) => {
    setIsDataLoading(true);
    setSyncStatus('syncing');
    try {
      const loadedPacks = await dataService.getPacks();
      setPacks(loadedPacks);
      setSyncStatus(auth?.currentUser ? 'synced' : 'offline');
      const includeCloud = Boolean(auth?.currentUser);
      scheduleDecksSync({ includeCloud, skipIfEmpty: true, delayMs: 150 });
      scheduleHabitSync({ includeCloud, delayMs: 800 });
    } catch (err) {
      console.error('Load initial data error:', err);
      setSyncStatus('offline');
    } finally {
      setIsDataLoading(false);
    }
  }, []);

  // Ensure localStorage decks are automatically indexed in Telegram Redis as soon as Mini App initData is ready
  useEffect(() => {
    if (!isReady) return;
    if (!getTelegramInitData()) return;
    scheduleDecksSync({
      includeCloud: Boolean(auth?.currentUser),
      skipIfEmpty: true,
      delayMs: 250,
    });
  }, [isReady, hasInitData]);

  useEffect(() => {
    const onHabitChanged = () => {
      scheduleHabitSync({ includeCloud: Boolean(auth?.currentUser), delayMs: 1200 });
    };
    const onDecksChanged = () => {
      scheduleDecksSync({ includeCloud: Boolean(auth?.currentUser), delayMs: 450 });
    };
    window.addEventListener('masteryquiz:habit-changed', onHabitChanged);
    window.addEventListener('masteryquiz:decks-changed', onDecksChanged);
    return () => {
      window.removeEventListener('masteryquiz:habit-changed', onHabitChanged);
      window.removeEventListener('masteryquiz:decks-changed', onDecksChanged);
    };
  }, []);

  const handleSelectPack = useCallback(
    async (pack: QuizPack) => {
      setActivePack(pack);
      setIsDataLoading(true);
      setSyncStatus('syncing');
      try {
        const [allLoadedQuestions, data] = await Promise.all([
          dataService.loadAllQuestionsForStudy(pack.id),
          dataService.getStudyState(pack.id),
        ]);

        setInputText(pack.inputText || '');
        setSetSize(pack.setSize || 20);

        const parsedFromText = parseQuestions(pack.inputText || '');
        const questionMap = new Map<string, Question>();

        allLoadedQuestions.forEach((q) => questionMap.set(q.id, q));

        parsedFromText.forEach((pq) => {
          const fingerPrint = pq.stem.trim().toLowerCase();
          const exists = Array.from(questionMap.values()).some(
            (v) => v.stem.trim().toLowerCase() === fingerPrint
          );
          if (!exists) {
            questionMap.set(pq.id, pq);
          }
        });

        const mergedQuestions = Array.from(questionMap.values());
        const stateMap = data?.questionsState
          ? new Map<string, any>(data.questionsState as any)
          : null;

        const questionsWithState = mergedQuestions.map((q) => {
          const state = stateMap?.get(q.id);
          if (state) {
            const resolvedBox = (state.leitnerBox ?? state.box ?? 1) as 1 | 2 | 3;
            const resolvedLapses = state.lapseCount ?? state.wrongCount ?? 0;
            return {
              ...q,
              packId: pack.id,
              packName: pack.name,
              box: resolvedBox,
              leitnerBox: resolvedBox,
              wrongCount: resolvedLapses,
              lapseCount: resolvedLapses,
              lastConfidence: state.lastConfidence,
              intervalHours: state.intervalHours,
              nextReviewAt: state.nextReviewAt,
              lastReviewedAt: state.lastReviewedAt,
              confidenceHistory: state.confidenceHistory,
            };
          }
          return { ...q, packId: pack.id, packName: pack.name };
        });

        setAllQuestions(questionsWithState);
        if (data?.setsMastery) {
          setSetsMastery(new Map(data.setsMastery));
        }

        if (dataService.getSettings().sessiyaSurvivalMode && questionsWithState.length > 0) {
          void dataService.prefetchSessiyaQuestions(pack.id, {
            candidateQuestions: questionsWithState,
            limit: 50,
          });
        }

        scheduleDecksSync({
          includeCloud: Boolean(user),
          skipIfEmpty: true,
          delayMs: 300,
        });
        setSyncStatus(user ? 'synced' : 'offline');
        if (questionsWithState.length > 0) {
          push('selection');
        } else {
          push('landing');
        }
      } catch (err) {
        console.error('Load pack data error:', err);
        setSyncStatus('offline');
      } finally {
        setIsDataLoading(false);
      }
    },
    [user, push]
  );

  // Telegram Native BackButton Synchronizer (show only when a valid back action exists; hide on root dashboards)
  const hasValidBackAction =
    navState.stack.length > 1 ||
    (currentEntry.view !== 'landing' &&
      currentEntry.view !== 'packs' &&
      currentEntry.view !== 'exam');

  useEffect(() => {
    if (!isTelegram || !tg?.BackButton) return;

    if (hasValidBackAction) {
      tg.BackButton.show();
      const onTgBack = () => {
        triggerHaptic('light');
        pop();
      };
      tg.BackButton.onClick(onTgBack);
      return () => {
        tg.BackButton.offClick(onTgBack);
      };
    }

    tg.BackButton.hide();
  }, [isTelegram, tg, hasValidBackAction, pop, triggerHaptic]);

  // Prevent Android WebView / Telegram from horizontally panning when opening the soft keyboard
  useEffect(() => {
    const resetHorizontalScroll = () => {
      if (typeof document === 'undefined' || typeof window === 'undefined') return;
      if (document.documentElement.scrollLeft !== 0) {
        document.documentElement.scrollLeft = 0;
      }
      if (document.body.scrollLeft !== 0) {
        document.body.scrollLeft = 0;
      }
      if (window.scrollX !== 0) {
        window.scrollTo(0, window.scrollY);
      }
    };

    const onFocusIn = () => {
      resetHorizontalScroll();
      setTimeout(resetHorizontalScroll, 60);
      setTimeout(resetHorizontalScroll, 220);
    };

    window.addEventListener('focusin', onFocusIn);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', resetHorizontalScroll);
    vv?.addEventListener('scroll', resetHorizontalScroll);

    return () => {
      window.removeEventListener('focusin', onFocusIn);
      vv?.removeEventListener('resize', resetHorizontalScroll);
      vv?.removeEventListener('scroll', resetHorizontalScroll);
    };
  }, []);

  // Telegram Closing Confirmation during active Study or Exam sessions
  const isActiveStudyOrExamSession =
    currentEntry.view === 'quiz' ||
    currentEntry.view === 'drill' ||
    currentEntry.view === 'exam-run';

  useEffect(() => {
    if (!isTelegram || !tg) return;
    try {
      if (isActiveStudyOrExamSession) {
        tg.enableClosingConfirmation?.();
      } else {
        tg.disableClosingConfirmation?.();
      }
    } catch {}
    return () => {
      try {
        tg.disableClosingConfirmation?.();
      } catch {}
    };
  }, [isTelegram, tg, isActiveStudyOrExamSession]);

  // Telegram Deep-Linking Handler (?startapp=study / ai_generator / goal_<N> / share_XYZ / deck_XYZ)
  const hasHandledTgDeepLink = useRef(false);
  useEffect(() => {
    if (!isReady || isAuthLoading || isDataLoading || hasHandledTgDeepLink.current) return;
    const startParam =
      window.Telegram?.WebApp?.initDataUnsafe?.start_param || getTelegramStartParam();

    const tgInitData = getTelegramInitData();
    if (tgInitData) {
      fetch('/api/telegram/engaged', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-telegram-init-data': tgInitData,
        },
        body: JSON.stringify({ engaged: true }),
      }).catch(() => {});
    }

    const target = parseTelegramStartTarget(startParam);
    if (!target) {
      hasHandledTgDeepLink.current = true;
      return;
    }

    hasHandledTgDeepLink.current = true;

    if (target.type === 'view') {
      if (target.sync) {
        void syncDecksToTelegram({
          includeCloud: Boolean(auth?.currentUser),
          skipIfEmpty: true,
        });
      }
      if (target.view === 'exam' && target.tab === 'ai') {
        const params = new URLSearchParams(window.location.search);
        params.set('tab', 'ai');
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}?${params.toString()}${window.location.hash}`
        );
        push('exam', { initialTab: 'ai' });
      } else {
        push(target.view);
      }
      return;
    }

    if (target.type === 'goal') {
      dataService.updateSettings({ dailyQuestionTarget: target.goal });
      showNotice(t('telegram.goalSyncedToast', { goal: target.goal }), 'success', 3500);
      push('packs');
      return;
    }

    if (target.type === 'draft') {
      (async () => {
        try {
          const headers: Record<string, string> = {};
          if (tgInitData) {
            headers['x-telegram-init-data'] = tgInitData;
          }
          const res = await fetch(
            `/api/telegram/get-draft?userId=${encodeURIComponent(target.id)}`,
            { headers }
          );
          if (!res.ok) {
            showNotice(t('telegram.draftLoadError'), 'error', 3500);
            return;
          }
          const data = (await res.json()) as { ok?: boolean; text?: string };
          const draftText = typeof data?.text === 'string' ? data.text.trim() : '';
          if (!draftText) {
            showNotice(t('telegram.draftLoadError'), 'error', 3500);
            return;
          }
          setPendingAiDraftText(draftText);
          const urlParams = new URLSearchParams(window.location.search);
          urlParams.set('tab', 'ai');
          window.history.replaceState(
            window.history.state,
            '',
            `${window.location.pathname}?${urlParams.toString()}${window.location.hash}`
          );
          push('exam', { initialTab: 'ai', draftText });
          showNotice(t('telegram.draftLoadedToast'), 'success', 3500);
        } catch (err) {
          console.error('Failed to load Telegram draft:', err);
          showNotice(t('telegram.draftLoadError'), 'error', 3500);
        }
      })();
      return;
    }

    if (target.type === 'share') {
      (async () => {
        try {
          const res = await fetch(`/api/share/${encodeURIComponent(target.id)}`);
          if (res.status === 404) {
            setShowExpiredShareDialog(true);
            return;
          }
          if (!res.ok) {
            showNotice(t('telegram.deckNotFound'), 'error', 3500);
            return;
          }
          const deck = await res.json();
          if (!deck || !Array.isArray(deck.questions) || deck.questions.length === 0) {
            setShowExpiredShareDialog(true);
            return;
          }
          setSharedPreviewDeck(deck);
        } catch (err) {
          console.error('Failed to load shared deck:', err);
          showNotice(t('telegram.deckNotFound'), 'error', 3500);
        }
      })();
      return;
    }

    const foundLocal = packs.find((p) => p.id === target.id);
    if (foundLocal) {
      handleSelectPack(foundLocal);
    } else if (packs.length > 0) {
      showNotice(t('telegram.deckNotFound'), 'error', 3500);
    }
  }, [isReady, isAuthLoading, isDataLoading, packs, handleSelectPack, push, showNotice, t]);

  const handleCreateOrUpdatePack = async (packData: Partial<QuizPack>) => {
    setSyncStatus('syncing');
    try {
      const packId = editingPack
        ? editingPack.id
        : packData.id || Math.random().toString(36).substring(2, 11);
      const fullPack: QuizPack = {
        ...packData,
        id: packId,
        name: packData.name || t('modals.packNewDefault'),
        color: packData.color || 'indigo',
        createdAt: editingPack ? editingPack.createdAt : Date.now(),
        lastStudied: Date.now(),
        questionCount: editingPack ? editingPack.questionCount : 0,
        setSize: packData.setSize || 20,
        inputText: packData.inputText || '',
      } as QuizPack;

      await dataService.savePack(fullPack);

      if (editingPack) {
        setPacks((prev) => prev.map((p) => (p.id === editingPack.id ? fullPack : p)));
      } else {
        setPacks((prev) => [fullPack, ...prev.filter((p) => p.id !== fullPack.id)]);
      }

      setSyncStatus(user ? 'synced' : 'offline');
      setShowPackModal(false);
      setEditingPack(null);
    } catch (err: any) {
      console.error('Save pack failed:', err);
      setSyncStatus('offline');
      showNotice(
        t('errors.savePackFailed', { message: err.message || t('common.unknownError') }),
        'error',
        4000
      );
    }
  };

  const handleDeletePack = async () => {
    if (!deletingPack) return;
    const packToDelete = deletingPack;
    setDeletingPack(null);
    setIsDataLoading(true);
    setSyncStatus('syncing');

    try {
      await dataService.deletePack(packToDelete.id);
      setPacks((prev) => prev.filter((p) => p.id !== packToDelete.id));
      if (activePack?.id === packToDelete.id) {
        setActivePack(null);
        reset('packs');
      }
      setSyncStatus(user ? 'synced' : 'offline');
    } catch (err: any) {
      console.error('Delete pack failed:', err);
      setSyncStatus('offline');
      showNotice(
        t('errors.deletePackFailed', { message: err.message || t('common.unknownError') }),
        'error',
        4000
      );
    } finally {
      setIsDataLoading(false);
    }
  };

  const handleExtendPack = async (pack: QuizPack) => {
    const newDeleteAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const updated = { ...pack, deleteAt: newDeleteAt };
    await dataService.savePack(updated);
    setPacks((prev) => prev.map((p) => (p.id === pack.id ? updated : p)));
  };

  useEffect(() => {
    if (!auth) {
      setIsAuthLoading(false);
      loadInitialData();
      return;
    }
    setIsAuthLoading(true);
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      const prevUser = prevAuthUserRef.current;
      prevAuthUserRef.current = u;
      setUser(u);
      setIsAuthLoading(false);

      if (u && !prevUser) {
        const currentPacks = await dataService.getPacks();
        if (currentPacks.length > 0) {
          const totalQs = currentPacks.reduce((acc, p) => acc + (p.questionCount || 0), 0);
          setGuestStats({ packCount: currentPacks.length, questionCount: totalQs });
          setShowMigrationModal(true);
        }
      }
      loadInitialData();
    });
    return unsubscribe;
  }, [loadInitialData]);

  const handleMigrate = async () => {
    setIsMigrating(true);
    try {
      const success = await dataService.syncToCloud();
      if (success) {
        setShowSyncSuccess(true);
        setTimeout(() => setShowSyncSuccess(false), 3000);
        await loadInitialData();
      }
    } catch (e) {
      console.error('Migration failed', e);
    } finally {
      setIsMigrating(false);
      setShowMigrationModal(false);
    }
  };

  const handleSaveProgress = useCallback(
    async (finalQuestions?: Question[]) => {
      if (!activePack) return;
      setSyncStatus('syncing');

      try {
        const questionsToSync = finalQuestions || allQuestions;

        let currentMastery = setsMastery;
        if (activeSet && session && session.mode === 'leitner') {
          const setIds = new Set(activeSet.questions.map((sq) => sq.id));
          const relevantQuestions = questionsToSync.filter((q) => setIds.has(q.id));

          if (relevantQuestions.length > 0 && relevantQuestions.every((q) => q.box === 3)) {
            setSetsMastery((prev) => {
              const next = new Map(prev);
              const current = prev.get(activeSet.id!);
              const bestRounds = current ? Math.min(current.bestRounds, session.rounds) : session.rounds;
              next.set(activeSet.id!, { bestRounds, lastMastered: Date.now() });
              currentMastery = next;
              return next;
            });
          }
        }

        const studyData = {
          questionsState: questionsToSync.map((q) => [
            q.id,
            {
              box: q.box,
              leitnerBox: q.leitnerBox ?? q.box,
              wrongCount: q.wrongCount,
              lapseCount: q.lapseCount ?? q.wrongCount,
              lastConfidence: q.lastConfidence,
              intervalHours: q.intervalHours,
              nextReviewAt: q.nextReviewAt,
              lastReviewedAt: q.lastReviewedAt,
              confidenceHistory: q.confidenceHistory,
            },
          ]),
          setsMastery: Array.from(currentMastery.entries()),
        };

        await dataService.saveStudyState(activePack.id, studyData);

        if (activePack.questionCount !== questionsToSync.length) {
          const updatedPack = { ...activePack, questionCount: questionsToSync.length };
          await dataService.savePack(updatedPack);
          setActivePack(updatedPack);
          setPacks((prev) => prev.map((p) => (p.id === activePack.id ? updatedPack : p)));
        }

        setSyncStatus(user ? 'synced' : 'offline');
      } catch (err) {
        console.error('Delayed save error:', err);
        setSyncStatus('offline');
      }
    },
    [user, activePack, activeSet, session, allQuestions, setsMastery]
  );

  const handleLogin = useCallback(async () => {
    if (hasInitData || window.Telegram?.WebApp?.initData) {
      setAuthError(t('auth.telegramNoGoogleDesc'));
      return;
    }
    if (!auth) {
      setAuthError(t('errors.firebaseNotConfigured'));
      return;
    }
    setAuthError(null);
    setIsAuthLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error: any) {
      console.error('Login error:', error);
      let message = t('errors.loginFailed', { message: error.message || t('common.unknownError') });
      if (error.code === 'auth/popup-blocked') {
        message = t('errors.popupBlocked');
      }
      setAuthError(message);
      showNotice(message, 'error', 4000);
      setIsAuthLoading(false);
    }
  }, [hasInitData, showNotice, t]);

  const handleRequestShareDeck = useCallback(
    async (packOrId: QuizPack | string, customText?: string) => {
      let pack =
        typeof packOrId === 'string'
          ? packs.find((p) => p.id === packOrId)
          : packOrId;
      if (!pack && typeof packOrId === 'string') {
        const latestPacks = await dataService.getPacks();
        pack = latestPacks.find((p) => p.id === packOrId);
      }
      if (!pack) {
        showNotice(t('telegram.deckNotFound'), 'error');
        return;
      }

      try {
        const payload = await dataService.prepareDeckSharePayload(pack);
        if (payload.questionCount === 0) {
          showNotice(t('telegram.emptyDeckShareError'), 'error');
          return;
        }

        showNotice(t('share.creatingLink'), 'default', 5000);
        const created = await createShareSession(payload);
        await dataService.attachShareIdToPack(pack.id, created.shareId);
        setAppNotice(null);

        const shareText =
          customText ||
          t('telegram.shareDeckWithCount', {
            name: created.deckName,
            count: created.questionCount,
          });

        setShareModalData({
          shareId: created.shareId,
          deckName: created.deckName,
          questionCount: created.questionCount,
          telegramUrl: created.telegramUrl,
          webUrl: created.webUrl,
          shareText,
        });
      } catch (err: any) {
        console.error('Ephemeral share failed:', err);
        if (err?.message === 'EMPTY_DECK') {
          showNotice(t('telegram.emptyDeckShareError'), 'error');
        } else {
          showNotice(t('telegram.shareCreateError'), 'error');
        }
      }
    },
    [packs, showNotice, t]
  );

  const importAndOpenSharedDeck = useCallback(
    async (deckToSave: NonNullable<typeof sharedPreviewDeck>) => {
      const saved = await dataService.saveSharedDeckLocally(deckToSave);
      if (saved.alreadyExists) {
        showNotice(
          t('telegram.deckAlreadySavedToast', { name: saved.pack.name }),
          'default',
          3500
        );
        if (location.pathname.startsWith('/share/')) {
          navigate('/', { replace: true });
        }
        await handleSelectPack(saved.pack);
        return;
      }
      setPacks((prev) => [saved.pack, ...prev.filter((p) => p.id !== saved.pack.id)]);
      showNotice(
        t('telegram.deckSavedToast', {
          name: saved.pack.name,
          count: saved.questions.length,
        }),
        'success',
        3500
      );
      if (location.pathname.startsWith('/share/')) {
        navigate('/', { replace: true });
      }
      await handleSelectPack(saved.pack);
    },
    [handleSelectPack, location.pathname, navigate, showNotice, t]
  );

  const handleSaveSharedPreviewDeck = useCallback(async () => {
    if (!sharedPreviewDeck || isSavingSharedDeck) return;
    setIsSavingSharedDeck(true);
    try {
      const deckToSave = sharedPreviewDeck;
      setSharedPreviewDeck(null);
      await importAndOpenSharedDeck(deckToSave);
    } catch (err) {
      console.error('Save shared deck failed:', err);
      showNotice(t('errors.retryTryAgain'), 'error');
    } finally {
      setIsSavingSharedDeck(false);
    }
  }, [sharedPreviewDeck, isSavingSharedDeck, importAndOpenSharedDeck, showNotice, t]);

  const handleLogout = useCallback(async () => {
    if (auth) await signOut(auth);
    setInputText('');
    setAllQuestions([]);
    setActiveSet(null);
    setSession(null);
    setPacks([]);
    setActivePack(null);
    reset('landing');
  }, [reset]);

  const handleParse = useCallback(async () => {
    if (!inputText.trim() || !activePack) return;

    setIsParsing(true);
    setParseProgress(0);
    setParseError(null);

    await new Promise((resolve) => setTimeout(resolve, 50));

    try {
      const questions = parseQuestions(inputText);

      if (questions.length === 0) {
        setParseError(t('errors.parseNoQuestions'));
        setIsParsing(false);
        return;
      }

      setAllQuestions(questions);

      const studyData = {
        questionsState: questions.map((q) => [
          q.id,
          {
            box: q.box,
            leitnerBox: q.leitnerBox ?? q.box,
            wrongCount: q.wrongCount,
            lapseCount: q.lapseCount ?? q.wrongCount,
          },
        ]),
        setsMastery: Array.from(setsMastery.entries()),
      };
      await dataService.saveStudyState(activePack.id, studyData);

      const updatedPack = {
        ...activePack,
        inputText,
        setSize,
        questionCount: questions.length,
        lastStudied: Date.now(),
      };
      await dataService.savePack(updatedPack);
      setActivePack(updatedPack);
      setPacks((prev) => prev.map((p) => (p.id === updatedPack.id ? updatedPack : p)));

      push('selection');
    } catch (err) {
      console.error('Parse error:', err);
      setParseError(t('errors.parseUnexpected'));
    } finally {
      setIsParsing(false);
      setParseProgress(0);
    }
  }, [inputText, activePack, setSize, setsMastery, push, t]);

  const startSet = useCallback(
    (set: QuizSet, mode: 'leitner' | 'quick-test' = 'leitner', pretestEnabled = false) => {
      if (dataService.getSettings().sessiyaSurvivalMode && activePack?.id) {
        const setQuestionIds = new Set(set.questions.map((q) => q.id));
        const remainingPackQuestions = allQuestions.filter((q) => !setQuestionIds.has(q.id));
        void dataService.prefetchSessiyaQuestions(activePack.id, {
          candidateQuestions: [...set.questions, ...remainingPackQuestions],
          limit: 50,
        });
      }
      setActiveSet(set);
      setSession({
        setId: set.id,
        questions: set.questions,
        startTime: Date.now(),
        rounds: 1,
        mode,
        pretestEnabled: mode === 'leitner' ? pretestEnabled : false,
      });
      push('quiz');
    },
    [push, activePack?.id, allQuestions]
  );

  const resetSetAndStart = useCallback(
    (set: QuizSet, pretestEnabled = false) => {
      const updatedQuestions = set.questions.map((q) => ({
        ...q,
        box: 1 as 1 | 2 | 3,
        leitnerBox: 1 as 1 | 2 | 3,
      }));
      const qIds = new Set(updatedQuestions.map((q) => q.id));
      setAllQuestions((prev) =>
        prev.map((q) =>
          qIds.has(q.id) ? { ...q, box: 1 as 1 | 2 | 3, leitnerBox: 1 as 1 | 2 | 3 } : q
        )
      );
      startSet({ ...set, questions: updatedQuestions }, 'leitner', pretestEnabled);
    },
    [startSet]
  );

  const startDrill = useCallback(
    (questions: Question[]) => {
      const initializedDrill = questions.map((q) => ({
        ...q,
        box: 1 as 1 | 2 | 3,
        leitnerBox: 1 as 1 | 2 | 3,
      }));
      setDrillSession({
        setId: activeSet?.id || 0,
        questions: initializedDrill,
        startTime: Date.now(),
        rounds: 1,
        mode: 'leitner',
      });
      push('drill');
    },
    [activeSet?.id, push]
  );

  const startMistakeClinic = useCallback(
    (questions: Question[]) => {
      const clinicQuestions = questions.map((q) => ({
        ...q,
        box: 1 as 1 | 2 | 3,
        leitnerBox: 1 as 1 | 2 | 3,
      }));
      setDrillSession({
        setId: 0,
        questions: clinicQuestions,
        startTime: Date.now(),
        rounds: 1,
        mode: 'leitner',
        isMistakeClinic: true,
      });
      push('drill', { isMistakeClinic: true }, t('view.mistakes'));
    },
    [push, t]
  );

  const openMistakeClinic = useCallback(async () => {
    const allowed = await push('mistakes');
    if (!allowed) return;
    if (location.pathname !== '/mistakes') {
      navigate('/mistakes', { replace: true });
    }
  }, [push, navigate, location.pathname]);

  const openAboutView = useCallback(async () => {
    const allowed = await push('about');
    if (!allowed) return;
    if (location.pathname !== '/about') {
      navigate('/about', { replace: true });
    }
  }, [push, navigate, location.pathname]);

  const handleUpdateQuestion = useCallback(
    (q: Question) => {
      setAllQuestions((prev) => prev.map((aq) => (aq.id === q.id ? q : aq)));
      const targetPackId = q.packId || activePack?.id;
      if (targetPackId) {
        dataService.updateCardReviewState(targetPackId, q).catch((err) => {
          console.error('Update card review state failed:', err);
        });
      }
    },
    [activePack?.id]
  );

  const handleComplete = useCallback(
    (finalSession: QuizSession) => {
      if (currentEntry.view === 'quiz') {
        setSession(finalSession);
        push('summary');
      } else {
        push('victory');
        handleSaveProgress(finalSession.questions);
      }
    },
    [currentEntry.view, push, handleSaveProgress]
  );

  const handleRefresh = useCallback(async () => {
    setIsDataLoading(true);
    setSyncStatus('syncing');
    try {
      await loadInitialData(true);
      if (activePack) {
        await handleSelectPack(activePack);
      }
      setSyncStatus(user ? 'synced' : 'offline');
    } catch (err) {
      console.error('Refresh error:', err);
      setSyncStatus('offline');
    } finally {
      setIsDataLoading(false);
    }
  }, [loadInitialData, activePack, handleSelectPack, user]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && user) {
        handleRefresh();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user, handleRefresh]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const weakPackId = params.get('weak');
    if (weakPackId && packs.length > 0) {
      const pack = packs.find((p) => p.id === weakPackId);
      if (pack) {
        handleSelectPack(pack);
      }
    }
  }, [location.search, packs, handleSelectPack]);

  useEffect(() => {
    const isShareRoute = location.pathname.startsWith('/share/');
    if (
      location.pathname !== '/' &&
      location.pathname !== '/exam' &&
      location.pathname !== '/mistakes' &&
      location.pathname !== '/about' &&
      !isShareRoute &&
      currentEntry?.view &&
      currentEntry.view !== 'landing'
    ) {
      navigate('/', { replace: true });
    } else if (
      location.pathname === '/mistakes' &&
      currentEntry?.view !== 'mistakes' &&
      currentEntry?.view !== 'drill'
    ) {
      navigate('/', { replace: true });
    } else if (location.pathname === '/about' && currentEntry?.view !== 'about') {
      navigate('/', { replace: true });
    } else if (isShareRoute && currentEntry?.view !== 'share') {
      navigate('/', { replace: true });
    }
  }, [location.pathname, currentEntry?.view, navigate]);

  const handleAdaptiveNavigate = useCallback(
    async (view: 'landing' | 'packs' | 'exam' | 'about') => {
      const allowed = await reset(view);
      if (!allowed) return;
      if (view === 'about') {
        if (location.pathname !== '/about') {
          navigate('/about');
        }
        return;
      }
      if (view === 'exam') {
        if (location.pathname !== '/exam') {
          navigate('/exam');
        }
        return;
      }
      if (location.pathname !== '/') {
        navigate('/');
      }
    },
    [reset, location.pathname, navigate]
  );

  const renderDashboard = () => (
    <motion.div
      key="landing"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
    >
      {activePack && navState.stack.length > 1 ? (
        <LandingView
          inputText={inputText}
          setInputText={setInputText}
          onParse={handleParse}
          user={user}
          onLogin={handleLogin}
          onLogout={handleLogout}
          isDataLoading={isDataLoading}
          sets={sets}
          isParsing={isParsing}
          parseProgress={parseProgress}
          parseError={parseError}
          authError={authError}
          onClearAuthError={() => setAuthError(null)}
          onBack={pop}
        />
      ) : (
        <PortalPage
          user={user}
          packs={packs}
          onLogin={handleLogin}
          onLogout={handleLogout}
          isAuthLoading={isAuthLoading}
          onStudy={() => push('packs')}
          onExam={() => push('exam')}
          onMistakes={openMistakeClinic}
          onRefreshData={() => loadInitialData(true)}
          onOpenSettings={() => setShowSettings(true)}
          onOpenHelp={() => setShowHelp(true)}
          onOpenAbout={openAboutView}
          onOpenWhatsNew={() => setShowWhatsNew(true)}
          unreadNewsCount={unreadNewsCount}
        />
      )}
    </motion.div>
  );

  const renderActiveView = () => {
    const view = currentEntry?.view;
    let activeContent: ReactNode;

    switch (view) {
      case 'landing':
        activeContent = renderDashboard();
        break;
      case 'packs':
        activeContent = (
          <motion.div
            key="packs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <PacksView
              packs={packs}
              onSelect={handleSelectPack}
              onCreate={() => setShowPackModal(true)}
              onEdit={(p) => {
                setEditingPack(p);
                setShowPackModal(true);
              }}
              onDelete={(p) => setDeletingPack(p)}
              onLogout={handleLogout}
              user={user}
              onExtend={handleExtendPack}
              onShare={handleRequestShareDeck}
            />
          </motion.div>
        );
        break;
      case 'selection':
        activeContent = (
          <motion.div
            key="selection"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <SelectionView
              sets={sets}
              onSelect={(s, pretestEnabled) => startSet(s, 'leitner', pretestEnabled)}
              onQuickTest={(s) => startSet(s, 'quick-test', false)}
              onResetSet={(s, pretestEnabled) => resetSetAndStart(s, pretestEnabled)}
              onBack={pop}
              onLogout={handleLogout}
              user={user}
              setSize={setSize}
              setSetSize={setSetSize}
              onEditPack={() => push('landing')}
            />
          </motion.div>
        );
        break;
      case 'mistakes':
        activeContent = (
          <motion.div
            key="mistakes"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <MistakeClinicView
              onStartClinic={startMistakeClinic}
              onBrowsePacks={() => {
                if (location.pathname !== '/') navigate('/');
                push('packs');
              }}
            />
          </motion.div>
        );
        break;
      case 'about':
        activeContent = (
          <motion.div
            key="about"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <AboutHelpView onOpenSettings={() => setShowSettings(true)} />
          </motion.div>
        );
        break;
      case 'quiz':
      case 'drill': {
        const activeQuizSession = view === 'quiz' ? session : drillSession;
        const isClinic = Boolean(activeQuizSession?.isMistakeClinic);
        activeContent = activeQuizSession ? (
          <motion.div
            key={view}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <QuizView
              session={activeQuizSession}
              onComplete={handleComplete}
              onBack={pop}
              onUpdateQuestion={handleUpdateQuestion}
              title={
                isClinic
                  ? t('mistakes.clinicBadge')
                  : view === 'drill'
                    ? t('quiz.weaknessDrill')
                    : undefined
              }
              isWeakPack={activePack?.isWeakPack}
              isMistakeClinic={isClinic}
            />
          </motion.div>
        ) : (
          renderDashboard()
        );
        break;
      }
      case 'exam':
        activeContent = (
          <motion.div
            key="exam"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <ExamDashboard
              user={user}
              onLogin={handleLogin}
              onStart={(pId, config) => {
                push('exam-run', { packId: pId, ...config });
              }}
              onRefreshPacks={() => loadInitialData(true)}
              initialDraftText={pendingAiDraftText}
            />
          </motion.div>
        );
        break;
      case 'exam-run':
        activeContent = (
          <motion.div
            key="exam-run"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <ExamScreen
              user={user}
              params={currentEntry.params}
              onResults={(id, data) =>
                id === 'cancel' ? pop() : replace('exam-results', { id, ...data })
              }
            />
          </motion.div>
        );
        break;
      case 'exam-results':
        activeContent = (
          <motion.div
            key="exam-results"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <ExamResults
              params={currentEntry.params}
              packName={packs.find((p) => p.id === currentEntry.params?.packId)?.name}
              onBack={() => pop()}
              onShareDeck={handleRequestShareDeck}
            />
          </motion.div>
        );
        break;
      case 'victory':
        activeContent = (
          <motion.div
            key="victory"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
          >
            <VictoryView onHome={() => reset('packs')} />
          </motion.div>
        );
        break;
      case 'summary':
        activeContent =
          session && activeSet ? (
            <motion.div
              key="summary"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-hidden"
            >
              <SummaryView
                session={session}
                pack={activePack}
                totalPackQuestions={allQuestions.length}
                onRetry={() => {
                  const isMastered = activeSet.questions.every((q) => q.box === 3);
                  if (isMastered) resetSetAndStart(activeSet);
                  else startSet(activeSet, 'leitner');
                }}
                onNextSet={() => {
                  const next = sets.find((s) => s.id === session.setId + 1);
                  if (next) startSet(next, 'leitner');
                  else push('selection');
                }}
                onHome={() => (activePack ? push('selection') : push('packs'))}
                onLogout={handleLogout}
                user={user}
                onDrill={startDrill}
                onSave={handleSaveProgress}
                previousBest={setsMastery.get(session.setId)?.bestRounds}
                onShare={handleRequestShareDeck}
              />
            </motion.div>
          ) : (
            renderDashboard()
          );
        break;
      default:
        activeContent = renderDashboard();
        break;
    }

    return <AnimatePresence mode="wait">{activeContent}</AnimatePresence>;
  };

  const isImmersiveView =
    currentEntry.view === 'quiz' ||
    currentEntry.view === 'drill' ||
    currentEntry.view === 'exam-run';

  const ThemeIcon = themeMode === 'dark' ? Moon : themeMode === 'light' ? Sun : Monitor;
  const themeLabel =
    themeMode === 'dark'
      ? t('settings.themeDarkLong')
      : themeMode === 'light'
        ? t('settings.themeLightLong')
        : t('settings.themeSystemLong');

  const SyncBadge = () => (
    <button
      type="button"
      onClick={() => {
        if (user) handleRefresh();
      }}
      aria-label={
        syncStatus === 'syncing'
          ? t('sync.ariaSyncing')
          : syncStatus === 'offline'
            ? user
              ? t('sync.ariaOffline')
              : t('sync.ariaGuest')
            : t('sync.ariaSynced')
      }
      className={`inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold transition-all m3-focus-ring border ${
        syncStatus === 'syncing'
          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-transparent'
          : syncStatus === 'offline'
            ? 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-warning)] border-[var(--md-sys-color-outline-variant)]/60'
            : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-transparent'
      } ${user ? 'cursor-pointer hover:brightness-95 active:scale-95' : 'cursor-default'}`}
    >
      {syncStatus === 'syncing' ? (
        <>
          <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
          <span className="hidden sm:inline">{t('sync.syncing')}</span>
        </>
      ) : syncStatus === 'offline' ? (
        <>
          <CloudOff className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{user ? t('sync.offline') : t('sync.local')}</span>
        </>
      ) : (
        <>
          <Cloud className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t('sync.synced')}</span>
        </>
      )}
    </button>
  );

  const WelcomeSyncBanner = () => {
    if (user || bannerDismissed || isImmersiveView || currentEntry.view === 'landing') return null;
    if (hasInitData) {
      return (
        <div className="w-full max-w-4xl min-w-0 mx-auto px-4 sm:px-6 pt-3 shrink-0">
          <div className="rounded-[20px] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] px-4 py-3 flex items-center justify-between gap-3 border border-[var(--md-sys-color-outline-variant)]/50 min-w-0 overflow-hidden">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-[12px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                <CloudOff className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-semibold truncate">{t('auth.telegramNoGoogleTitle')}</p>
                <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                  {t('auth.continueGuestLocal')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <M3Button variant="tonal" size="sm" onClick={() => setBannerDismissed(true)}>
                {t('auth.guestLocalBadge')}
              </M3Button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="w-full max-w-4xl min-w-0 mx-auto px-4 sm:px-6 pt-3 shrink-0">
        <div className="rounded-[20px] bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] px-4 py-3 flex items-center justify-between gap-3 border border-[var(--md-sys-color-outline-variant)]/40 min-w-0 overflow-hidden">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-[12px] bg-[var(--md-sys-color-surface-container-lowest)]/80 text-[var(--md-sys-color-secondary)] flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <p className="text-xs sm:text-sm font-semibold truncate">{t('sync.bannerPrompt')}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <M3Button variant="filled" size="sm" onClick={() => setShowBenefitsModal(true)}>
              {t('sync.signIn')}
            </M3Button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label={t('sync.dismissBanner')}
              className="w-9 h-9 rounded-full hover:bg-[var(--md-sys-color-on-secondary-container)]/10 flex items-center justify-center cursor-pointer m3-focus-ring shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const tgShellStyle =
    isTelegram && viewportStableHeight > 0
      ? { height: `${viewportStableHeight}px` }
      : undefined;

  if (isAuthLoading) {
    return (
      <div
        style={tgShellStyle}
        className="tg-safe-shell flex flex-col w-full max-w-full h-[100dvh] overflow-hidden items-center justify-center bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)] gap-4"
      >
        <Loader2 className="w-11 h-11 text-[var(--md-sys-color-primary)] animate-spin" />
        <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
          {t('common.appLoading')}
        </p>
      </div>
    );
  }

  return (
    <div
      style={tgShellStyle}
      className="tg-safe-shell flex w-full max-w-full h-[100dvh] overflow-hidden bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)] font-sans transition-colors duration-200"
    >
      {/* Adaptive Navigation Rail (Desktop shrink-0 flex sibling) & Bottom Bar (Mobile) */}
      <AdaptiveNav
        currentView={currentEntry.view}
        onNavigate={handleAdaptiveNavigate}
        onOpenSettings={() => setShowSettings(true)}
        onOpenHelp={() => setShowHelp(true)}
        unreadNewsCount={unreadNewsCount}
      />

      {/* Main Content Area (flex-1 min-w-0 scrollable column) */}
      <div
        className={
          !isImmersiveView
            ? 'flex-1 min-w-0 w-full h-full overflow-y-auto overflow-x-hidden flex flex-col pb-[calc(5.5rem+var(--tg-safe-bottom,0px))] md:pb-6'
            : 'flex-1 min-w-0 w-full h-full overflow-y-auto overflow-x-hidden flex flex-col'
        }
      >
        {/* Single Compact M3 Frosted Glass Top App Bar inside flex-1 content area */}
        {!isImmersiveView && (
          <header className="sticky top-0 z-[55] shrink-0 m3-glass border-t-0 border-l-0 border-r-0 h-14 px-3 sm:px-6 w-full max-w-full min-w-0 flex items-center">
            <div className="max-w-4xl mx-auto w-full min-w-0 flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {navState.stack.length > 1 ? (
                  <>
                    <BackButton />
                    <Breadcrumb />
                  </>
                ) : (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="md:hidden w-8 h-8 rounded-[10px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-extrabold text-xs flex items-center justify-center shrink-0">
                      MQ
                    </div>
                    <span className="m3-title text-base text-[var(--md-sys-color-on-surface)] tracking-tight truncate">
                      Mastery<span className="text-[var(--md-sys-color-primary)]">Quiz</span>
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <LanguageSwitcher variant="compact" />
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setShowWhatsNew(true);
                  }}
                  title={t('whatsNew.openBtn')}
                  aria-label={t('whatsNew.openBtn')}
                  className="relative w-9 h-9 rounded-full bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center border border-[var(--md-sys-color-outline-variant)]/50 cursor-pointer m3-focus-ring"
                >
                  <Sparkles className="w-4 h-4" />
                  {unreadNewsCount > 0 && (
                    <span
                      aria-label={t('whatsNew.unreadBadge', { count: unreadNewsCount })}
                      className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-surface)]"
                    />
                  )}
                </button>
                <SyncBadge />
                <button
                  type="button"
                  onClick={cycleThemeMode}
                  title={themeLabel}
                  aria-label={t('nav.themeAria', { label: themeLabel })}
                  className="md:hidden w-9 h-9 rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] flex items-center justify-center border border-[var(--md-sys-color-outline-variant)]/50 cursor-pointer m3-focus-ring"
                >
                  <ThemeIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>
        )}

        <WelcomeSyncBanner />

        {/* Toast Notifications */}
        <M3Snackbar
          message={showSyncSuccess ? t('sync.syncSuccess') : appNotice?.message ?? null}
          tone={showSyncSuccess ? 'success' : appNotice?.tone ?? 'default'}
          icon={showSyncSuccess ? <Check className="w-4 h-4" /> : undefined}
        />

        {/* Global Modals */}
        <AnimatePresence>
          {showBenefitsModal && (
            <M3Dialog
              key="benefits-modal"
              isOpen={showBenefitsModal}
              onClose={() => setShowBenefitsModal(false)}
              title={t('sync.cloudTitle')}
              subtitle={t('sync.cloudSubtitle')}
              icon={<Cloud className="w-5 h-5" />}
              maxWidthClass="max-w-md"
            >
              <div className="p-6 space-y-5">
                <div className="space-y-3">
                  {[t('sync.benefit1'), t('sync.benefit2'), t('sync.benefit3')].map((text, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-3 bg-[var(--md-sys-color-surface-container)] p-3.5 rounded-[16px]"
                    >
                      <div className="w-8 h-8 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                      </div>
                      <span className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                        {text}
                      </span>
                    </div>
                  ))}
                </div>

                {hasInitData ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-[16px] bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/50 space-y-1.5">
                      <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                        {t('auth.telegramNoGoogleTitle')}
                      </p>
                      <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                        {t('auth.telegramNoGoogleDesc')}
                      </p>
                    </div>
                    <M3Button
                      variant="tonal"
                      size="lg"
                      fullWidth
                      onClick={() => setShowBenefitsModal(false)}
                    >
                      {t('auth.continueGuestLocal')}
                    </M3Button>
                  </div>
                ) : (
                  <M3Button
                    variant="filled"
                    size="lg"
                    fullWidth
                    onClick={() => {
                      setShowBenefitsModal(false);
                      handleLogin();
                    }}
                  >
                    {t('sync.signInGoogle')}
                  </M3Button>
                )}
              </div>
            </M3Dialog>
          )}
          {showMigrationModal && (
            <Suspense key="migration-modal" fallback={<M3LazyFallback variant="modal" />}>
              <MigrationModal
                packCount={guestStats.packCount}
                questionCount={guestStats.questionCount}
                onConfirm={handleMigrate}
                onCancel={() => setShowMigrationModal(false)}
                isMigrating={isMigrating}
              />
            </Suspense>
          )}
          {showPackModal && (
            <Suspense key="pack-modal" fallback={<M3LazyFallback variant="modal" />}>
              <PackModal
                onClose={() => {
                  setShowPackModal(false);
                  setEditingPack(null);
                }}
                onSave={handleCreateOrUpdatePack}
                initialPack={editingPack || undefined}
              />
            </Suspense>
          )}
          {deletingPack && (
            <Suspense key="delete-pack-confirm" fallback={<M3LazyFallback variant="modal" />}>
              <ConfirmModal
                title={t('packs.deleteConfirmTitle')}
                message={t('packs.deleteConfirmMsg', {
                  name: deletingPack.name,
                  count: deletingPack.questionCount,
                })}
                confirmLabel={t('packs.deleteConfirmBtn')}
                onConfirm={handleDeletePack}
                onCancel={() => setDeletingPack(null)}
              />
            </Suspense>
          )}
          {showSettings && (
            <Suspense key="settings-modal" fallback={<M3LazyFallback variant="modal" />}>
              <SettingsModal
                isOpen={showSettings}
                onClose={() => setShowSettings(false)}
                user={user}
                onRefreshData={() => loadInitialData(true)}
              />
            </Suspense>
          )}
          {showHelp && (
            <Suspense key="help-modal" fallback={<M3LazyFallback variant="modal" />}>
              <HelpModal
                isOpen={showHelp}
                onClose={() => setShowHelp(false)}
                onOpenAbout={openAboutView}
              />
            </Suspense>
          )}
          {showWhatsNew && (
            <Suspense key="whats-new-modal" fallback={<M3LazyFallback variant="modal" />}>
              <WhatsNewModal
                isOpen={showWhatsNew}
                onClose={() => setShowWhatsNew(false)}
              />
            </Suspense>
          )}
          {sharedPreviewDeck && (
            <M3Dialog
              key="shared-preview-modal"
              isOpen={Boolean(sharedPreviewDeck)}
              onClose={() => {
                if (!isSavingSharedDeck) setSharedPreviewDeck(null);
              }}
              title={t('telegram.sharedPreviewTitle')}
              subtitle={t('telegram.sharedPreviewSubtitle', {
                count: sharedPreviewDeck.questions.length,
              })}
              icon={<BookOpen className="w-5 h-5" />}
              maxWidthClass="max-w-md"
              footer={
                <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
                  <M3Button
                    variant="text"
                    disabled={isSavingSharedDeck}
                    onClick={() => setSharedPreviewDeck(null)}
                  >
                    {t('common.cancel')}
                  </M3Button>
                  <M3Button
                    variant="filled"
                    disabled={isSavingSharedDeck}
                    onClick={handleSaveSharedPreviewDeck}
                    icon={
                      isSavingSharedDeck ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )
                    }
                  >
                    {isSavingSharedDeck ? t('telegram.savingDeck') : t('telegram.saveToMyDecks')}
                  </M3Button>
                </div>
              }
            >
              <div className="p-4 sm:p-6 space-y-4 w-full max-w-full min-w-0 overflow-x-hidden break-words">
                <div className="p-4 rounded-[18px] bg-[var(--md-sys-color-primary-container)]/55 text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]/40 w-full min-w-0 overflow-hidden">
                  <h3 className="m3-title text-lg break-words [overflow-wrap:anywhere]">
                    {sharedPreviewDeck.name}
                  </h3>
                  <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 break-words">
                    {t('telegram.sharedPreviewHint')}
                  </p>
                </div>

                <div className="space-y-2 w-full min-w-0">
                  <p className="m3-label text-xs uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
                    {t('telegram.sharedPreviewQuestionsLabel')}
                  </p>
                  <div className="space-y-2 max-h-48 overflow-y-auto overflow-x-hidden pr-1 w-full min-w-0">
                    {sharedPreviewDeck.questions.slice(0, 3).map((q, idx) => (
                      <div
                        key={`${q.id || 'q'}-${idx}`}
                        className="p-3 rounded-[14px] bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface)] leading-relaxed break-words [overflow-wrap:anywhere] w-full min-w-0"
                      >
                        <span className="font-bold text-[var(--md-sys-color-primary)] mr-1.5">
                          {idx + 1}.
                        </span>
                        {q.text}
                      </div>
                    ))}
                    {sharedPreviewDeck.questions.length > 3 && (
                      <p className="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] px-1">
                        {t('telegram.sharedPreviewMoreQuestions', {
                          count: sharedPreviewDeck.questions.length - 3,
                        })}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </M3Dialog>
          )}
          {showExpiredShareDialog && (
            <M3Dialog
              key="expired-share-modal"
              isOpen={showExpiredShareDialog}
              onClose={() => setShowExpiredShareDialog(false)}
              title={t('telegram.expiredTitle')}
              icon={<Clock className="w-5 h-5" />}
              maxWidthClass="max-w-md"
              footer={
                <div className="flex justify-end">
                  <M3Button variant="filled" onClick={() => setShowExpiredShareDialog(false)}>
                    {t('telegram.expiredBtn')}
                  </M3Button>
                </div>
              }
            >
              <div className="p-6 space-y-3">
                <p className="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
                  {t('telegram.expiredMessage')}
                </p>
                <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed">
                  {t('telegram.expiredDesc')}
                </p>
              </div>
            </M3Dialog>
          )}
          {pendingConfirm && (
            <Suspense key="pending-confirm-modal" fallback={<M3LazyFallback variant="modal" />}>
              <ConfirmModal
                title={pendingConfirm.options.title || t('common.confirm')}
                message={pendingConfirm.options.message}
                confirmLabel={pendingConfirm.options.confirmLabel || t('common.confirm')}
                isDestructive={pendingConfirm.options.isDestructive ?? true}
                onConfirm={() => {
                  pendingConfirm.resolve(true);
                  setPendingConfirm(null);
                }}
                onCancel={() => {
                  pendingConfirm.resolve(false);
                  setPendingConfirm(null);
                }}
              />
            </Suspense>
          )}
          {shareModalData && (
            <Suspense key="share-modal" fallback={<M3LazyFallback variant="modal" />}>
              <ShareModal
                shareData={shareModalData}
                onClose={() => setShareModalData(null)}
                onToast={(message, tone) => showNotice(message, tone || 'default', 2800)}
              />
            </Suspense>
          )}
        </AnimatePresence>

        <RouterErrorBoundary onReturnDashboard={() => reset('landing')}>
          <Suspense fallback={<M3LazyFallback variant="page" />}>
            <div className="w-full max-w-full overflow-x-hidden min-w-0 flex-1 flex flex-col">
              <Routes>
                <Route path="/" element={renderActiveView()} />
                <Route path="/exam" element={renderActiveView()} />
                <Route path="/mistakes" element={renderActiveView()} />
                <Route path="/about" element={renderActiveView()} />
                <Route
                  path="/share/:shareId"
                  element={
                    <SharePreviewView
                      onSaveDeck={importAndOpenSharedDeck}
                      onGoHome={() => {
                        navigate('/');
                        reset('landing');
                      }}
                    />
                  }
                />
                <Route path="*" element={renderDashboard()} />
              </Routes>
            </div>
          </Suspense>
        </RouterErrorBoundary>
      </div>
    </div>
  );
}

function RouterErrorFallback({
  error,
  errorInfo,
  onReset,
}: {
  error: Error | null;
  errorInfo: ErrorInfo | null;
  onReset: () => void;
}) {
  const { t } = useLanguage();
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 text-left bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)]">
      <div className="max-w-lg w-full rounded-[24px] p-6 bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-error)]/40 shadow-[var(--md-sys-elevation-2)] space-y-4">
        <div className="space-y-1">
          <h2 className="m3-headline text-lg text-[var(--md-sys-color-error)]">
            {t('common.errorTitle')}
          </h2>
          <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface)] break-words">
            {error?.name ? `${error.name}: ` : ''}
            {error?.message || t('common.unknownError')}
          </p>
        </div>
        {import.meta.env.DEV && (error?.stack || errorInfo?.componentStack) && (
          <pre className="text-[11px] leading-relaxed p-3 rounded-[14px] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] overflow-x-auto max-h-48 whitespace-pre-wrap break-words">
            {error?.stack || errorInfo?.componentStack}
          </pre>
        )}
        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            className="min-h-[40px] px-5 py-2 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold text-sm cursor-pointer"
            onClick={onReset}
          >
            {t('nav.home')}
          </button>
          <button
            type="button"
            className="min-h-[40px] px-5 py-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] font-semibold text-sm cursor-pointer"
            onClick={() => window.location.reload()}
          >
            {t('common.reload')}
          </button>
        </div>
      </div>
    </div>
  );
}

const CHUNK_RELOAD_STORAGE_KEY = 'mq_chunk_reload_ts';

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: string; message?: string };
  const name = (err.name || '').toLowerCase();
  const message = (err.message || '').toLowerCase();
  return (
    name === 'chunkloaderror' ||
    message.includes('failed to fetch dynamically imported module') ||
    message.includes('loading chunk') ||
    message.includes('importing a module script failed')
  );
}

export function triggerChunkLoadReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastRaw = window.sessionStorage?.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastTs = lastRaw ? Number(lastRaw) : 0;
    if (Number.isFinite(lastTs) && Date.now() - lastTs < 10000) {
      return false;
    }
    window.sessionStorage?.setItem(CHUNK_RELOAD_STORAGE_KEY, String(Date.now()));
  } catch {}
  window.location.reload();
  return true;
}

function ChunkUpdatingFallback() {
  const { t } = useLanguage();
  return (
    <div className="flex-1 flex flex-col items-center justify-center py-24 gap-4 bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)]">
      <Loader2 className="w-11 h-11 text-[var(--md-sys-color-primary)] animate-spin" />
      <p className="text-sm font-semibold text-[var(--md-sys-color-on-surface-variant)]">
        {t('common.appLoading')}
      </p>
    </div>
  );
}

class RouterErrorBoundary extends Component<
  { children: ReactNode; onReturnDashboard?: () => void },
  { hasError: boolean; isReloading: boolean; error: Error | null; errorInfo: ErrorInfo | null }
> {
  constructor(props: { children: ReactNode; onReturnDashboard?: () => void }) {
    super(props);
    this.state = { hasError: false, isReloading: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, isReloading: isChunkLoadError(error), error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Router content error:', error, info);
    if (isChunkLoadError(error)) {
      const reloaded = triggerChunkLoadReload();
      this.setState({ isReloading: reloaded, errorInfo: info });
      return;
    }
    this.setState({ isReloading: false, errorInfo: info });
  }

  render() {
    if (this.state.hasError) {
      if (this.state.isReloading) {
        return <ChunkUpdatingFallback />;
      }
      return (
        <RouterErrorFallback
          error={this.state.error}
          errorInfo={this.state.errorInfo}
          onReset={() => {
            this.setState({ hasError: false, isReloading: false, error: null, errorInfo: null });
            this.props.onReturnDashboard?.();
          }}
        />
      );
    }
    return this.props.children;
  }
}

function AppErrorFallback({ error, onReset }: { error: Error | null; onReset: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col items-center justify-center h-[100dvh] overflow-y-auto overflow-x-hidden p-6 text-center bg-[var(--md-sys-color-background)] text-[var(--md-sys-color-on-background)]">
      <div className="max-w-md w-full rounded-[24px] p-8 bg-[var(--md-sys-color-surface-container-lowest)] border border-[var(--md-sys-color-outline-variant)] shadow-[var(--md-sys-elevation-2)]">
        <h2 className="m3-headline text-xl mb-2 text-[var(--md-sys-color-on-surface)]">
          {t('common.errorTitle')}
        </h2>
        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] mb-4 break-words">
          {error?.message || t('common.unknownError')}
        </p>
        {import.meta.env.DEV && error?.stack && (
          <pre className="text-left text-[11px] leading-relaxed p-3 mb-5 rounded-[14px] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] overflow-x-auto max-h-40 whitespace-pre-wrap break-words">
            {error.stack}
          </pre>
        )}
        <button
          type="button"
          className="min-h-[44px] px-6 py-2.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold text-sm cursor-pointer"
          onClick={() => {
            onReset();
            window.location.reload();
          }}
        >
          {t('common.reload')}
        </button>
      </div>
    </div>
  );
}

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; isReloading: boolean; error: Error | null }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, isReloading: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, isReloading: isChunkLoadError(error), error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App error:', error, info);
    if (isChunkLoadError(error)) {
      const reloaded = triggerChunkLoadReload();
      if (reloaded) {
        this.setState({ isReloading: true });
      } else {
        this.setState({ isReloading: false });
      }
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.state.isReloading) {
        return (
          <div className="min-h-screen flex flex-col">
            <ChunkUpdatingFallback />
          </div>
        );
      }
      return (
        <AppErrorFallback
          error={this.state.error}
          onReset={() => this.setState({ hasError: false, isReloading: false, error: null })}
        />
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const existingTg = useTelegramOptional();
  const appTree = (
    <ThemeProvider>
      <LanguageProvider>
        <AppErrorBoundary>
          <BrowserRouter>
            <NavigationProvider>
              <AppContent />
            </NavigationProvider>
          </BrowserRouter>
        </AppErrorBoundary>
      </LanguageProvider>
    </ThemeProvider>
  );

  if (existingTg) {
    return appTree;
  }

  return <TelegramProvider>{appTree}</TelegramProvider>;
}
