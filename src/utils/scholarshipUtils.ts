export type ShieldRiskTier = 'critical' | 'caution' | 'safe';

export interface FinancialShieldEvaluation {
  gpa: number;
  tier: ShieldRiskTier;
  progressPercent: number;
}

export const MIN_GPA = 2.0;
export const MAX_GPA = 5.0;
export const LOAN_SAFE_GPA = 3.0;
export const STIPEND_SAFE_GPA = 3.56;
export const STIPEND_SCORE_THRESHOLD = 71;
export const MIN_SUBJECTS = 1;
export const MAX_SUBJECTS = 20;

export function clampGpa(value: unknown, fallback = 3.4): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(MAX_GPA, Math.max(MIN_GPA, num));
  return Math.round(clamped * 100) / 100;
}

export function clampSubjectCount(value: unknown, fallback = 5): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(MAX_SUBJECTS, Math.max(MIN_SUBJECTS, Math.round(num)));
}

export function evaluateFinancialShield(rawGpa: number): FinancialShieldEvaluation {
  const gpa = clampGpa(rawGpa);
  let tier: ShieldRiskTier = 'safe';
  if (gpa < LOAN_SAFE_GPA) {
    tier = 'critical';
  } else if (gpa <= 3.55) {
    tier = 'caution';
  } else {
    tier = 'safe';
  }

  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((gpa - MIN_GPA) / (MAX_GPA - MIN_GPA)) * 100))
  );

  return { gpa, tier, progressPercent };
}

/**
 * Projects a 5.0-scale HEMIS GPA from a 0-100 exam score percentage
 * (71 points = 3.55 GPA stipend boundary, 60 points = 3.00 GPA loan boundary, 100 points = 5.00 GPA).
 */
export function projectGpaFromExamScore(scorePercent: number): number {
  const safeScore = Number.isFinite(scorePercent) ? Math.min(100, Math.max(0, scorePercent)) : 0;
  return clampGpa(safeScore / 20, MIN_GPA);
}

export function isExamScoreStipendSafe(scorePercent: number): boolean {
  const safeScore = Number.isFinite(scorePercent) ? scorePercent : 0;
  return safeScore >= STIPEND_SCORE_THRESHOLD;
}

export function projectCumulativeGpa(
  currentGpa: number,
  subjectCount: number,
  examScorePercent: number
): number {
  const safeCurrent = clampGpa(currentGpa);
  const safeSubjects = clampSubjectCount(subjectCount);
  const examGpa = projectGpaFromExamScore(examScorePercent);
  const totalPrevious = safeCurrent * Math.max(0, safeSubjects - 1);
  return clampGpa((totalPrevious + examGpa) / safeSubjects, safeCurrent);
}
