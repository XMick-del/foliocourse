import type {
  Course,
  CourseModule,
  CourseProgress,
  FlashcardRating,
  Lesson,
  QuizQuestion,
} from '../types/course';

const STORAGE_KEY_COURSES = 'foliocourse_courses_v1';
const STORAGE_KEY_PROGRESS = 'foliocourse_progress_v1';

export function createEmptyProgress(): CourseProgress {
  return {
    completedLessonIds: [],
    flashcardRatings: {},
    quizAnswers: {},
    labExploredLessonIds: [],
    generatedModuleQuizzes: {},
  };
}

export function getAllLessons(course: Course): Lesson[] {
  return course.modules.flatMap((m) => m.lessons);
}

export function getModuleQuizQuestions(
  module: CourseModule,
  progress: CourseProgress | undefined
): QuizQuestion[] {
  const custom = progress?.generatedModuleQuizzes?.[module.id];
  if (Array.isArray(custom) && custom.length > 0) {
    return custom;
  }
  return module.lessons.flatMap((l) => l.quiz);
}

export interface QuizSummary {
  total: number;
  answered: number;
  correct: number;
  percent: number;
  isComplete: boolean;
  verdict: string;
}

export function calculateQuizSummary(
  questions: QuizQuestion[],
  answers: Record<string, number>
): QuizSummary {
  const total = questions.length;
  let answered = 0;
  let correct = 0;
  for (const q of questions) {
    if (q.id in answers) {
      answered++;
      if (answers[q.id] === q.correctIndex) {
        correct++;
      }
    }
  }
  const percent = total === 0 ? 0 : Math.round((correct / total) * 100);
  const isComplete = total > 0 && answered === total;
  const verdict = !isComplete
    ? 'In Progress'
    : percent >= 85
    ? 'Mastered'
    : percent >= 65
    ? 'Solid Understanding'
    : 'Needs Review';

  return { total, answered, correct, percent, isComplete, verdict };
}

export function getCourseStats(
  course: Course,
  progress: CourseProgress | undefined
): {
  totalLessons: number;
  completedLessons: number;
  completionPercent: number;
  totalMinutes: number;
  totalFlashcards: number;
  masteredFlashcards: number;
  totalQuestions: number;
  answeredQuestions: number;
  correctQuestions: number;
} {
  const safeProgress = progress ?? createEmptyProgress();
  const lessons = getAllLessons(course);
  const totalLessons = lessons.length;
  const completedSet = new Set(safeProgress.completedLessonIds);
  const completedLessons = lessons.filter((l) => completedSet.has(l.id)).length;

  const totalMinutes = lessons.reduce((acc, l) => acc + l.durationMinutes, 0);

  const allFlashcards = lessons.flatMap((l) => l.flashcards);
  const totalFlashcards = allFlashcards.length;
  const masteredFlashcards = allFlashcards.filter(
    (card) => safeProgress.flashcardRatings[card.id] === 'mastered'
  ).length;

  const allQuestions = course.modules.flatMap((m) =>
    getModuleQuizQuestions(m, safeProgress)
  );
  const summary = calculateQuizSummary(allQuestions, safeProgress.quizAnswers);

  const completionPercent =
    totalLessons === 0
      ? 0
      : Math.round((completedLessons / totalLessons) * 100);

  return {
    totalLessons,
    completedLessons,
    completionPercent,
    totalMinutes,
    totalFlashcards,
    masteredFlashcards,
    totalQuestions: summary.total,
    answeredQuestions: summary.answered,
    correctQuestions: summary.correct,
  };
}

export function toggleLessonCompletion(
  progress: CourseProgress,
  lessonId: string
): CourseProgress {
  const exists = progress.completedLessonIds.includes(lessonId);
  const completedLessonIds = exists
    ? progress.completedLessonIds.filter((id) => id !== lessonId)
    : [...progress.completedLessonIds, lessonId];
  return {
    ...progress,
    completedLessonIds,
  };
}

export function markLabExplored(
  progress: CourseProgress,
  lessonId: string
): CourseProgress {
  if (progress.labExploredLessonIds.includes(lessonId)) {
    return progress;
  }
  return {
    ...progress,
    labExploredLessonIds: [...progress.labExploredLessonIds, lessonId],
  };
}

export function rateFlashcard(
  progress: CourseProgress,
  cardId: string,
  rating: FlashcardRating
): CourseProgress {
  return {
    ...progress,
    flashcardRatings: {
      ...progress.flashcardRatings,
      [cardId]: rating,
    },
  };
}

export function recordQuizAnswer(
  progress: CourseProgress,
  questionId: string,
  selectedIndex: number
): CourseProgress {
  return {
    ...progress,
    quizAnswers: {
      ...progress.quizAnswers,
      [questionId]: selectedIndex,
    },
  };
}

export function clearLessonQuizAnswers(
  progress: CourseProgress,
  questionIds: string[]
): CourseProgress {
  const nextAnswers = { ...progress.quizAnswers };
  for (const id of questionIds) {
    delete nextAnswers[id];
  }
  return {
    ...progress,
    quizAnswers: nextAnswers,
  };
}

export function setModuleGeneratedQuiz(
  progress: CourseProgress,
  moduleId: string,
  questions: QuizQuestion[]
): CourseProgress {
  const prevModuleQuestions = progress.generatedModuleQuizzes?.[moduleId] ?? [];
  const nextAnswers = { ...progress.quizAnswers };
  for (const q of prevModuleQuestions) {
    delete nextAnswers[q.id];
  }
  return {
    ...progress,
    quizAnswers: nextAnswers,
    generatedModuleQuizzes: {
      ...(progress.generatedModuleQuizzes ?? {}),
      [moduleId]: questions,
    },
  };
}

export function loadStoredCourses(): Course[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_COURSES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredCourses(courses: Course[]): void {
  if (typeof window === 'undefined') return;
  try {
    const customOnly = courses.filter((c) => !c.isSample);
    window.localStorage.setItem(STORAGE_KEY_COURSES, JSON.stringify(customOnly));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadStoredProgress(): Record<string, CourseProgress> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveStoredProgress(
  progressMap: Record<string, CourseProgress>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY_PROGRESS,
      JSON.stringify(progressMap)
    );
  } catch {
    // Ignore quota errors cleanly
  }
}
