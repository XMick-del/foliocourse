import type { Course, CourseProgress } from '../types/course';
import {
  calculateQuizSummary,
  createEmptyProgress,
  getModuleQuizQuestions,
} from './courseProgress';

const STORAGE_KEY_STUDY_LOG = 'foliocourse_study_log_v1';

export interface DailyStudyRecord {
  actions: number;
  lessonsCompleted: number;
  quizzesAnswered: number;
  flashcardsReviewed: number;
}

export type StudyActivityLog = Record<string, DailyStudyRecord>;

export type StudyActivityKind =
  | 'lesson'
  | 'quiz'
  | 'flashcard'
  | 'lab';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function recordStudyActivity(
  log: StudyActivityLog,
  dateKey: string,
  kind: StudyActivityKind
): StudyActivityLog {
  const existing = log[dateKey] ?? {
    actions: 0,
    lessonsCompleted: 0,
    quizzesAnswered: 0,
    flashcardsReviewed: 0,
  };

  return {
    ...log,
    [dateKey]: {
      actions: existing.actions + 1,
      lessonsCompleted:
        existing.lessonsCompleted + (kind === 'lesson' ? 1 : 0),
      quizzesAnswered:
        existing.quizzesAnswered + (kind === 'quiz' ? 1 : 0),
      flashcardsReviewed:
        existing.flashcardsReviewed + (kind === 'flashcard' ? 1 : 0),
    },
  };
}

export interface StreakDay {
  date: string;
  shortLabel: string;
  actions: number;
  intensity: 0 | 1 | 2 | 3;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  todayActions: number;
  history14Days: StreakDay[];
}

export function calculateStreakSummary(
  log: StudyActivityLog,
  todayKey: string = getLocalDateKey()
): StreakSummary {
  const activeDates = Object.keys(log)
    .filter((k) => (log[k]?.actions ?? 0) > 0)
    .sort();

  const activeSet = new Set(activeDates);
  const totalActiveDays = activeDates.length;
  const todayActions = log[todayKey]?.actions ?? 0;

  // Current streak: start from today if active, otherwise check yesterday so unbroken streaks stay alive
  let currentStreak = 0;
  let cursor = activeSet.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  while (activeSet.has(cursor)) {
    currentStreak++;
    cursor = shiftDateKey(cursor, -1);
  }

  // Longest streak across recorded history
  let longestStreak = 0;
  if (activeDates.length > 0) {
    let run = 1;
    longestStreak = 1;
    for (let i = 1; i < activeDates.length; i++) {
      if (shiftDateKey(activeDates[i - 1], 1) === activeDates[i]) {
        run++;
        if (run > longestStreak) longestStreak = run;
      } else {
        run = 1;
      }
    }
  }

  const history14Days: StreakDay[] = [];
  for (let offset = -13; offset <= 0; offset++) {
    const date = shiftDateKey(todayKey, offset);
    const actions = log[date]?.actions ?? 0;
    const intensity: 0 | 1 | 2 | 3 =
      actions === 0 ? 0 : actions <= 2 ? 1 : actions <= 5 ? 2 : 3;
    const [, mm, dd] = date.split('-');
    history14Days.push({
      date,
      shortLabel: `${Number(mm)}/${Number(dd)}`,
      actions,
      intensity,
    });
  }

  return {
    currentStreak,
    longestStreak,
    totalActiveDays,
    todayActions,
    history14Days,
  };
}

export interface ModuleProgressBreakdown {
  moduleId: string;
  number: number;
  title: string;
  firstLessonId: string;
  completedLessons: number;
  totalLessons: number;
  isCompleted: boolean;
  quizCorrect: number;
  quizAnswered: number;
  quizTotal: number;
  quizAccuracyPercent: number | null;
}

export interface CourseProgressBreakdown {
  courseId: string;
  title: string;
  subject: string;
  completedModules: number;
  totalModules: number;
  completedLessons: number;
  totalLessons: number;
  completionPercent: number;
  quizCorrect: number;
  quizAnswered: number;
  quizTotal: number;
  quizAccuracyPercent: number | null;
  flashcardsMastered: number;
  flashcardsTotal: number;
  modules: ModuleProgressBreakdown[];
}

export interface FullProgressReport {
  totalCompletedModules: number;
  totalModules: number;
  moduleCompletionPercent: number;
  totalCompletedLessons: number;
  totalLessons: number;
  overallQuizCorrect: number;
  overallQuizAnswered: number;
  overallQuizTotal: number;
  overallQuizAccuracyPercent: number | null;
  totalMasteredFlashcards: number;
  totalFlashcards: number;
  streak: StreakSummary;
  courses: CourseProgressBreakdown[];
}

export function buildProgressReport(
  courses: Course[],
  progressMap: Record<string, CourseProgress>,
  studyLog: StudyActivityLog,
  todayKey: string = getLocalDateKey()
): FullProgressReport {
  let totalCompletedModules = 0;
  let totalModules = 0;
  let totalCompletedLessons = 0;
  let totalLessons = 0;
  let overallQuizCorrect = 0;
  let overallQuizAnswered = 0;
  let overallQuizTotal = 0;
  let totalMasteredFlashcards = 0;
  let totalFlashcards = 0;

  const courseBreakdowns: CourseProgressBreakdown[] = courses.map((course) => {
    const prog = progressMap[course.id] ?? createEmptyProgress();
    const completedSet = new Set(prog.completedLessonIds);

    let cCompletedModules = 0;
    let cCompletedLessons = 0;
    let cTotalLessons = 0;
    let cQuizCorrect = 0;
    let cQuizAnswered = 0;
    let cQuizTotal = 0;
    let cFlashcardsMastered = 0;
    let cFlashcardsTotal = 0;

    const moduleBreakdowns: ModuleProgressBreakdown[] = course.modules.map(
      (mod) => {
        const modTotalLessons = mod.lessons.length;
        const modCompletedLessons = mod.lessons.filter((l) =>
          completedSet.has(l.id)
        ).length;
        const isCompleted =
          modTotalLessons > 0 && modCompletedLessons === modTotalLessons;

        if (isCompleted) cCompletedModules++;
        cCompletedLessons += modCompletedLessons;
        cTotalLessons += modTotalLessons;

        for (const lesson of mod.lessons) {
          cFlashcardsTotal += lesson.flashcards.length;
          cFlashcardsMastered += lesson.flashcards.filter(
            (fc) => prog.flashcardRatings[fc.id] === 'mastered'
          ).length;
        }

        const modQuestions = getModuleQuizQuestions(mod, prog);
        const quizSummary = calculateQuizSummary(modQuestions, prog.quizAnswers);
        cQuizCorrect += quizSummary.correct;
        cQuizAnswered += quizSummary.answered;
        cQuizTotal += quizSummary.total;

        return {
          moduleId: mod.id,
          number: mod.number,
          title: mod.title,
          firstLessonId: mod.lessons[0]?.id ?? '',
          completedLessons: modCompletedLessons,
          totalLessons: modTotalLessons,
          isCompleted,
          quizCorrect: quizSummary.correct,
          quizAnswered: quizSummary.answered,
          quizTotal: quizSummary.total,
          quizAccuracyPercent:
            quizSummary.answered > 0
              ? Math.round((quizSummary.correct / quizSummary.answered) * 100)
              : null,
        };
      }
    );

    totalCompletedModules += cCompletedModules;
    totalModules += course.modules.length;
    totalCompletedLessons += cCompletedLessons;
    totalLessons += cTotalLessons;
    overallQuizCorrect += cQuizCorrect;
    overallQuizAnswered += cQuizAnswered;
    overallQuizTotal += cQuizTotal;
    totalMasteredFlashcards += cFlashcardsMastered;
    totalFlashcards += cFlashcardsTotal;

    return {
      courseId: course.id,
      title: course.title,
      subject: course.subject,
      completedModules: cCompletedModules,
      totalModules: course.modules.length,
      completedLessons: cCompletedLessons,
      totalLessons: cTotalLessons,
      completionPercent:
        cTotalLessons === 0
          ? 0
          : Math.round((cCompletedLessons / cTotalLessons) * 100),
      quizCorrect: cQuizCorrect,
      quizAnswered: cQuizAnswered,
      quizTotal: cQuizTotal,
      quizAccuracyPercent:
        cQuizAnswered > 0
          ? Math.round((cQuizCorrect / cQuizAnswered) * 100)
          : null,
      flashcardsMastered: cFlashcardsMastered,
      flashcardsTotal: cFlashcardsTotal,
      modules: moduleBreakdowns,
    };
  });

  return {
    totalCompletedModules,
    totalModules,
    moduleCompletionPercent:
      totalModules === 0
        ? 0
        : Math.round((totalCompletedModules / totalModules) * 100),
    totalCompletedLessons,
    totalLessons,
    overallQuizCorrect,
    overallQuizAnswered,
    overallQuizTotal,
    overallQuizAccuracyPercent:
      overallQuizAnswered > 0
        ? Math.round((overallQuizCorrect / overallQuizAnswered) * 100)
        : null,
    totalMasteredFlashcards,
    totalFlashcards,
    streak: calculateStreakSummary(studyLog, todayKey),
    courses: courseBreakdowns,
  };
}

export function loadStudyLog(): StudyActivityLog {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_STUDY_LOG);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveStudyLog(log: StudyActivityLog): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY_STUDY_LOG, JSON.stringify(log));
  } catch {
    // Ignore storage quota errors
  }
}
