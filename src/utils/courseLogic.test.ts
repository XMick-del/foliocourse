import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyOutputStatus,
  evaluateFormula,
  isValidFormula,
  sampleCurvePoints,
} from './formulaEngine';
import {
  calculateQuizSummary,
  clearLessonQuizAnswers,
  createEmptyProgress,
  getCourseStats,
  getModuleQuizQuestions,
  markLabExplored,
  rateFlashcard,
  recordQuizAnswer,
  setModuleGeneratedQuiz,
  toggleLessonCompletion,
} from './courseProgress';
import {
  formatFileSize,
  hasPdfMagicHeader,
  MAX_PDF_BYTES,
  validatePdfMetadata,
} from './pdfValidation';
import { buildSamplePdfBytes } from './samplePdf';
import {
  buildProgressReport,
  calculateStreakSummary,
  recordStudyActivity,
  shiftDateKey,
} from './studyStats';
import {
  formatGeminiError,
  generateWithRetry,
} from '../../server/geminiCourse';
import type { Course } from '../types/course';

test('formulaEngine evaluates arithmetic, powers, variables, and math helpers safely', () => {
  const vars = { po2: 40, p50: 27, n: 2.7 };
  const sat = evaluateFormula(
    '100 * (po2 ^ n) / ((po2 ^ n) + (p50 ^ n))',
    vars
  );
  assert.ok(sat > 74 && sat < 76, `Expected ~74.8%, got ${sat}`);

  assert.equal(evaluateFormula('clamp(120, 0, 100)', {}), 100);
  assert.equal(evaluateFormula('round(3.14159, 2)', {}), 3.14);
  assert.equal(evaluateFormula('10 / 0', {}), 0);
  assert.equal(isValidFormula('a + b * 2', { a: 1, b: 3 }), true);
  assert.equal(isValidFormula('unknown_fn(5)', {}), false);
});

test('sampleCurvePoints generates ordered x/y coordinates across range', () => {
  const points = sampleCurvePoints(
    {
      xLabel: 'PO2',
      yLabel: 'Saturation',
      xVar: 'x',
      xMin: 0,
      xMax: 100,
      yFormula: 'x * 0.5 + b',
    },
    { b: 10 },
    10
  );
  assert.equal(points.length, 11);
  assert.deepEqual(points[0], { x: 0, y: 10 });
  assert.deepEqual(points[10], { x: 100, y: 60 });
});

test('classifyOutputStatus reports LOW, NOMINAL, and ELEVATED accurately', () => {
  assert.equal(classifyOutputStatus(65, [70, 100]), 'LOW');
  assert.equal(classifyOutputStatus(85, [70, 100]), 'NOMINAL');
  assert.equal(classifyOutputStatus(110, [70, 100]), 'ELEVATED');
});

test('courseProgress tracks lessons, flashcards, quizzes, and stats cleanly', () => {
  const mockCourse: Course = {
    id: 'c1',
    title: 'Test Course',
    subtitle: 'Sub',
    subject: 'Physics',
    sourceFilename: 'test.pdf',
    sourcePages: 12,
    depth: 'standard',
    createdAt: '2026-01-01',
    overview: 'Overview',
    learningOutcomes: ['Outcome 1'],
    modules: [
      {
        id: 'm1',
        number: 1,
        title: 'Module 1',
        objective: 'Learn',
        lessons: [
          {
            id: 'l1',
            title: 'Lesson 1',
            durationMinutes: 8,
            summary: 'Sum',
            steps: [],
            lab: {
              kind: 'process_flow',
              title: 'Flow',
              summary: 'Flow',
              steps: [],
            },
            flashcards: [
              { id: 'f1', front: 'Q1', back: 'A1' },
              { id: 'f2', front: 'Q2', back: 'A2' },
            ],
            quiz: [
              {
                id: 'q1',
                question: '1+1?',
                options: ['1', '2'],
                correctIndex: 1,
                explanation: 'Math',
              },
            ],
          },
          {
            id: 'l2',
            title: 'Lesson 2',
            durationMinutes: 12,
            summary: 'Sum 2',
            steps: [],
            lab: {
              kind: 'process_flow',
              title: 'Flow 2',
              summary: 'Flow 2',
              steps: [],
            },
            flashcards: [],
            quiz: [],
          },
        ],
      },
    ],
  };

  let progress = createEmptyProgress();
  progress = toggleLessonCompletion(progress, 'l1');
  progress = markLabExplored(progress, 'l1');
  progress = rateFlashcard(progress, 'f1', 'mastered');
  progress = recordQuizAnswer(progress, 'q1', 1);

  const stats = getCourseStats(mockCourse, progress);
  assert.equal(stats.totalLessons, 2);
  assert.equal(stats.completedLessons, 1);
  assert.equal(stats.completionPercent, 50);
  assert.equal(stats.totalMinutes, 20);
  assert.equal(stats.masteredFlashcards, 1);
  assert.equal(stats.correctQuestions, 1);

  progress = clearLessonQuizAnswers(progress, ['q1']);
  assert.equal(getCourseStats(mockCourse, progress).answeredQuestions, 0);
});

test('pdfValidation enforces PDF type, size limits, and %PDF- magic header', () => {
  assert.equal(validatePdfMetadata('', '', 100).valid, false);
  assert.equal(
    validatePdfMetadata('notes.txt', 'text/plain', 500).valid,
    false
  );
  assert.equal(
    validatePdfMetadata('empty.pdf', 'application/pdf', 0).valid,
    false
  );
  assert.equal(
    validatePdfMetadata('huge.pdf', 'application/pdf', MAX_PDF_BYTES + 1).valid,
    false
  );
  assert.equal(
    validatePdfMetadata('paper.pdf', 'application/pdf', 2048).valid,
    true
  );
  assert.equal(formatFileSize(1536), '1.5 KB');

  const sampleBytes = buildSamplePdfBytes();
  assert.equal(hasPdfMagicHeader(sampleBytes), true);
  assert.equal(hasPdfMagicHeader(new Uint8Array([1, 2, 3, 4, 5])), false);
});

test('calculateQuizSummary and setModuleGeneratedQuiz manage module quizzes accurately', () => {
  const mod = {
    id: 'm1',
    number: 1,
    title: 'Module 1',
    objective: 'Test',
    lessons: [
      {
        id: 'l1',
        title: 'L1',
        durationMinutes: 5,
        summary: 'S',
        steps: [],
        lab: { kind: 'process_flow' as const, title: 'F', summary: 'F', steps: [] },
        flashcards: [],
        quiz: [
          {
            id: 'orig_q1',
            questionType: 'multiple_choice' as const,
            question: 'Orig?',
            options: ['A', 'B'],
            correctIndex: 0,
            explanation: 'Exp',
          },
        ],
      },
    ],
  };

  let progress = createEmptyProgress();
  assert.equal(getModuleQuizQuestions(mod, progress).length, 1);

  const generated = [
    {
      id: 'gen_1',
      questionType: 'true_false' as const,
      question: 'Statement 1 is true.',
      options: ['True', 'False'],
      correctIndex: 0,
      explanation: 'Confirmed on Page 2.',
      sourcePage: 'Page 2',
    },
    {
      id: 'gen_2',
      questionType: 'multiple_choice' as const,
      question: 'Which option?',
      options: ['X', 'Y', 'Z', 'W'],
      correctIndex: 2,
      explanation: 'Confirmed on Page 4.',
      sourcePage: 'Page 4',
    },
  ];

  progress = setModuleGeneratedQuiz(progress, 'm1', generated);
  const activeQuestions = getModuleQuizQuestions(mod, progress);
  assert.equal(activeQuestions.length, 2);
  assert.equal(activeQuestions[0].questionType, 'true_false');

  progress = recordQuizAnswer(progress, 'gen_1', 0);
  let summary = calculateQuizSummary(activeQuestions, progress.quizAnswers);
  assert.equal(summary.isComplete, false);
  assert.equal(summary.correct, 1);

  progress = recordQuizAnswer(progress, 'gen_2', 2);
  summary = calculateQuizSummary(activeQuestions, progress.quizAnswers);
  assert.equal(summary.isComplete, true);
  assert.equal(summary.percent, 100);
  assert.equal(summary.verdict, 'Mastered');
});

test('studyStats calculates study streaks and module completion breakdowns accurately', () => {
  assert.equal(shiftDateKey('2026-12-09', -1), '2026-12-08');

  let log = {};
  log = recordStudyActivity(log, '2026-12-05', 'lesson');
  log = recordStudyActivity(log, '2026-12-07', 'quiz');
  log = recordStudyActivity(log, '2026-12-08', 'flashcard');
  log = recordStudyActivity(log, '2026-12-09', 'lesson');
  log = recordStudyActivity(log, '2026-12-09', 'quiz');

  const streak = calculateStreakSummary(log, '2026-12-09');
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 3);
  assert.equal(streak.totalActiveDays, 4);
  assert.equal(streak.todayActions, 2);
  assert.equal(streak.history14Days.length, 14);
  assert.equal(streak.history14Days[13].actions, 2);

  // Streak stays alive through yesterday if today has 0 actions yet
  const streakPendingToday = calculateStreakSummary(log, '2026-12-10');
  assert.equal(streakPendingToday.currentStreak, 3);

  // Streak resets if a full day is missed
  const streakBroken = calculateStreakSummary(log, '2026-12-11');
  assert.equal(streakBroken.currentStreak, 0);

  const course: Course = {
    id: 'c_stats',
    title: 'Stats Course',
    subtitle: 'Sub',
    subject: 'Math',
    sourceFilename: 'stats.pdf',
    sourcePages: 10,
    depth: 'standard',
    createdAt: '2026-12-01',
    overview: 'Overview',
    learningOutcomes: [],
    modules: [
      {
        id: 'm1',
        number: 1,
        title: 'Module 1',
        objective: 'Obj 1',
        lessons: [
          {
            id: 'l1',
            title: 'L1',
            durationMinutes: 5,
            summary: 'S',
            steps: [],
            lab: { kind: 'process_flow', title: 'F', summary: 'F', steps: [] },
            flashcards: [{ id: 'f1', front: 'Q', back: 'A' }],
            quiz: [
              {
                id: 'q1',
                question: 'Q1',
                options: ['A', 'B'],
                correctIndex: 0,
                explanation: 'E',
              },
              {
                id: 'q2',
                question: 'Q2',
                options: ['A', 'B'],
                correctIndex: 1,
                explanation: 'E',
              },
            ],
          },
        ],
      },
      {
        id: 'm2',
        number: 2,
        title: 'Module 2',
        objective: 'Obj 2',
        lessons: [
          {
            id: 'l2',
            title: 'L2',
            durationMinutes: 6,
            summary: 'S2',
            steps: [],
            lab: { kind: 'process_flow', title: 'F2', summary: 'F2', steps: [] },
            flashcards: [],
            quiz: [],
          },
        ],
      },
    ],
  };

  let p = createEmptyProgress();
  p = toggleLessonCompletion(p, 'l1');
  p = rateFlashcard(p, 'f1', 'mastered');
  p = recordQuizAnswer(p, 'q1', 0); // correct
  p = recordQuizAnswer(p, 'q2', 0); // wrong

  const report = buildProgressReport([course], { c_stats: p }, log, '2026-12-09');
  assert.equal(report.totalCompletedModules, 1);
  assert.equal(report.totalModules, 2);
  assert.equal(report.moduleCompletionPercent, 50);
  assert.equal(report.overallQuizAccuracyPercent, 50);
  assert.equal(report.totalMasteredFlashcards, 1);
  assert.equal(report.courses[0].modules[0].isCompleted, true);
  assert.equal(report.courses[0].modules[0].quizAccuracyPercent, 50);
  assert.equal(report.courses[0].modules[1].isCompleted, false);
});

test('formatGeminiError unwraps JSON 503 errors and generateWithRetry recovers via retries and fallback', async () => {
  const raw503 = new Error(
    '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}'
  );
  const formatted503 = formatGeminiError(raw503);
  assert.equal(formatted503.status, 503);
  assert.equal(formatted503.message.startsWith('{'), false);
  assert.match(formatted503.message, /high demand/i);

  const formatted429 = formatGeminiError(
    new Error('{"error":{"code":429,"message":"Quota","status":"RESOURCE_EXHAUSTED"}}')
  );
  assert.equal(formatted429.status, 429);

  // Recovers on 2nd primary attempt
  let primaryAttempts = 0;
  const recovered = await generateWithRetry(
    async () => {
      primaryAttempts++;
      if (primaryAttempts < 2) throw raw503;
      return 'ok-primary';
    },
    async () => 'ok-fallback',
    [5, 5]
  );
  assert.equal(recovered, 'ok-primary');
  assert.equal(primaryAttempts, 2);

  // Falls back when primary stays 503
  let fallbackCalled = 0;
  const viaFallback = await generateWithRetry(
    async () => {
      throw raw503;
    },
    async () => {
      fallbackCalled++;
      return 'ok-fallback';
    },
    [5]
  );
  assert.equal(viaFallback, 'ok-fallback');
  assert.equal(fallbackCalled, 1);
});
