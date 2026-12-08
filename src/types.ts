/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ConfidenceRating = 'guess' | 'unsure' | 'certain';

export interface ConfidenceHistoryEntry {
  rating: ConfidenceRating;
  correct: boolean;
  timestamp: number;
}

export interface ReviewState {
  id: string;
  packId?: string;
  box: 1 | 2 | 3;
  leitnerBox: 1 | 2 | 3;
  wrongCount: number;
  lapseCount: number;
  lastConfidence?: ConfidenceRating;
  intervalHours?: number;
  nextReviewAt?: number;
  nextDueAt?: number;
  lastReviewedAt?: number;
  confidenceHistory?: ConfidenceHistoryEntry[];
}

export interface Question {
  id: string;
  stem: string;
  options: string[];
  correctAnswer: string;
  wrongCount: number;
  box: 1 | 2 | 3;
  packId?: string;
  packName?: string;
  leitnerBox?: 1 | 2 | 3;
  lapseCount?: number;
  lastConfidence?: ConfidenceRating;
  intervalHours?: number;
  nextReviewAt?: number;
  nextDueAt?: number;
  lastReviewedAt?: number;
  confidenceHistory?: ConfidenceHistoryEntry[];
}

export type AppView =
  | 'landing'
  | 'packs'
  | 'selection'
  | 'quiz'
  | 'summary'
  | 'drill'
  | 'victory'
  | 'mistakes'
  | 'about';

export type SyncStatus = 'synced' | 'syncing' | 'offline';

export interface QuizPack {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  deleteAt: number | null;
  questionCount: number;
  lastStudied: number;
  inputText?: string;
  setSize: number;
  isWeakPack?: boolean;
  originalExamId?: string;
}

export interface QuizSet {
  id: number;
  questions: Question[];
  mastery?: {
    bestRounds: number;
    lastMastered: number;
  };
}

export interface QuizSession {
  setId: number;
  questions: Question[];
  startTime: number;
  rounds: number;
  endTime?: number;
  mode: 'leitner' | 'quick-test';
  pretestEnabled?: boolean;
  isMistakeClinic?: boolean;
}

export interface ExamQuestion {
  id?: string;
  text: string;
  options: string[];
  correctIndex: number;
  hemisRaw?: string;
  difficulty: 'oson' | 'orta' | 'qiyin';
  topic: string | null;
  explanation?: string;
  source_platform: 'exam';
  createdAt: any;
  createdBy: string;
  timesUsed: number;
  timesCorrect: number;
  timesIncorrect: number;
  
  // AI Metadata
  origin?: 'ai-generated' | 'manual' | 'hemis-import';
  sourceText?: string;
  sourceSnippet?: string;
  sourceReference?: string;
  generationModel?: string;
  confidenceScore?: number;
  bloomsLevel?: 'Remember' | 'Understand' | 'Apply' | 'Analyze';
  aiReviewed?: boolean;
}

export interface ExamSession {
  examType: 'joriy' | 'oraliq' | 'yakuniy' | 'custom';
  questions: ExamQuestion[];
  answers: (number | null)[]; // index of selected option
  flags: boolean[];
  startTime: number;
  totalTime: number; // in seconds
  packId: string;
}

export interface ExamHistory {
  id?: string;
  packId: string;
  examType: string;
  totalQuestions: number;
  correctCount: number;
  score: number;
  grade: string;
  ects: string;
  timeUsed: number;
  timeTotal: number;
  topicBreakdown: { 
    [topic: string]: { 
      correct: number; 
      total: number; 
    } 
  };
  failedQuestionIds: string[];
  createdAt: any;
  config?: {
    questionCount: number;
    timeLimit: number;
    difficulties: { oson: number; orta: number; qiyin: number };
  };
}
