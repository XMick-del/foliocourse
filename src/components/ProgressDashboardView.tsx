import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  Layers,
  Target,
} from 'lucide-react';
import type { FullProgressReport } from '../utils/studyStats';

interface ProgressDashboardViewProps {
  report: FullProgressReport;
  onBackToLibrary: () => void;
  onOpenCourseModule: (courseId: string, lessonId?: string) => void;
}

export const ProgressDashboardView: React.FC<ProgressDashboardViewProps> = ({
  report,
  onBackToLibrary,
  onOpenCourseModule,
}) => {
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const flashcardPercent =
    report.totalFlashcards === 0
      ? 0
      : Math.round(
          (report.totalMasteredFlashcards / report.totalFlashcards) * 100
        );

  const maxDailyActions = Math.max(
    4,
    ...report.streak.history14Days.map((d) => d.actions)
  );

  const focusedDay =
    hoveredDayIndex !== null
      ? report.streak.history14Days[hoveredDayIndex]
      : report.streak.history14Days[report.streak.history14Days.length - 1];

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-61px)]">
      <div className="mx-auto max-w-7xl px-6 py-8 space-y-8">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <button
              type="button"
              onClick={onBackToLibrary}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Course Library</span>
            </button>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
              Progress & Statistics
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Completed modules, quiz accuracy across your courses, and daily
              study streak activity saved in this browser.
            </p>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            {report.courses.length}{' '}
            {report.courses.length === 1 ? 'course' : 'courses'} ·{' '}
            {report.totalCompletedLessons} of {report.totalLessons} lessons
            completed
          </div>
        </div>

        {/* Top 4 KPI Summary Cards */}
        <section
          aria-label="Overall learning statistics"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Completed Modules</span>
              <Award className="h-4 w-4 text-blue-700" aria-hidden="true" />
            </div>
            <div className="mt-2.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {report.totalCompletedModules}
              <span className="ml-1.5 text-sm font-normal text-slate-400">
                / {report.totalModules}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>{report.moduleCompletionPercent}% modules complete</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-700 transition-all duration-300"
                style={{ width: `${report.moduleCompletionPercent}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Quiz Accuracy</span>
              <Target className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="mt-2.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {report.overallQuizAccuracyPercent !== null
                ? `${report.overallQuizAccuracyPercent}%`
                : '—'}
            </div>
            <div className="mt-2 text-xs text-slate-500 tabular-nums">
              {report.overallQuizAnswered > 0
                ? `${report.overallQuizCorrect} / ${report.overallQuizAnswered} answered correctly`
                : `${report.overallQuizTotal} questions ready across modules`}
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{
                  width: `${report.overallQuizAccuracyPercent ?? 0}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Study Streak</span>
              <Flame className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <div className="mt-2.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {report.streak.currentStreak}
              <span className="ml-1.5 text-sm font-normal text-slate-400">
                {report.streak.currentStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 tabular-nums">
              Longest: {report.streak.longestStreak}{' '}
              {report.streak.longestStreak === 1 ? 'day' : 'days'} · Today:{' '}
              {report.streak.todayActions}{' '}
              {report.streak.todayActions === 1 ? 'action' : 'actions'}
            </div>
            <div className="mt-2 text-[11px] text-slate-400 tabular-nums">
              {report.streak.totalActiveDays} total active{' '}
              {report.streak.totalActiveDays === 1 ? 'day' : 'days'}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Flashcards Mastered</span>
              <Layers className="h-4 w-4 text-slate-600" aria-hidden="true" />
            </div>
            <div className="mt-2.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
              {report.totalMasteredFlashcards}
              <span className="ml-1.5 text-sm font-normal text-slate-400">
                / {report.totalFlashcards}
              </span>
            </div>
            <div className="mt-2 text-xs text-slate-500 tabular-nums">
              {flashcardPercent}% of active recall deck
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-slate-800 transition-all duration-300"
                style={{ width: `${flashcardPercent}%` }}
              />
            </div>
          </div>
        </section>

        {/* Two-Column Visual Analytics Row */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Course Quiz Accuracy & Module Progress Chart */}
          <section
            aria-label="Quiz accuracy by course"
            className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Quiz Accuracy by Course
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Measured strictly from answered module quiz questions
                    against a 70% mastery benchmark.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-xs bg-blue-700" />
                    <span>Accuracy %</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-3 w-0.5 border-l border-dashed border-amber-600" />
                    <span>70% Benchmark</span>
                  </span>
                </div>
              </div>

              {/* SVG Axis Header & Course Bars */}
              <div className="mt-6 space-y-5">
                {report.courses.map((course) => {
                  const hasAttempts = course.quizAnswered > 0;
                  const accuracy = course.quizAccuracyPercent ?? 0;
                  const barColor = !hasAttempts
                    ? 'bg-slate-200'
                    : accuracy >= 70
                    ? 'bg-emerald-600'
                    : 'bg-amber-500';

                  return (
                    <div key={course.courseId} className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCourseModule(course.courseId)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer"
                        >
                          {course.title}
                        </button>
                        <div className="font-mono text-xs tabular-nums">
                          {hasAttempts ? (
                            <span className="font-semibold text-slate-900">
                              {accuracy}%{' '}
                              <span className="font-normal text-slate-500">
                                ({course.quizCorrect}/{course.quizAnswered})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              Not attempted · {course.quizTotal} Qs
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Bar track with 70% target line */}
                      <div className="relative h-6 w-full overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                        <div
                          className={`h-full transition-all duration-300 ${barColor}`}
                          style={{ width: `${hasAttempts ? accuracy : 0}%` }}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 border-l border-dashed border-amber-600/80"
                          style={{ left: '70%' }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {course.completedModules}/{course.totalModules}{' '}
                          modules complete
                        </span>
                        <span>
                          {course.completedLessons}/{course.totalLessons}{' '}
                          lessons ({course.completionPercent}%)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-3 font-mono text-[11px] text-slate-400 tabular-nums">
              <span>0%</span>
              <span>35%</span>
              <span>70% target</span>
              <span>100%</span>
            </div>
          </section>

          {/* Right: Study Streak & 14-Day Activity Visualization */}
          <section
            aria-label="Study streak and 14-day activity"
            className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    14-Day Study Activity
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Lessons, labs, flashcards, and quiz checks recorded daily.
                  </p>
                </div>
                {focusedDay && (
                  <div className="text-right font-mono text-xs tabular-nums">
                    <div className="font-semibold text-slate-900">
                      {focusedDay.actions}{' '}
                      {focusedDay.actions === 1 ? 'action' : 'actions'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {focusedDay.shortLabel}
                    </div>
                  </div>
                )}
              </div>

              {/* Streak Summary Row */}
              <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-100 py-3">
                <div>
                  <div className="text-[11px] text-slate-500">Current</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {report.streak.currentStreak}d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Longest</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {report.streak.longestStreak}d
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">Active Days</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {report.streak.totalActiveDays}
                  </div>
                </div>
              </div>

              {/* 14-Day Bar Visualization */}
              <div className="mt-6">
                <div
                  className="grid grid-cols-14 items-end gap-1.5 h-32 border-b border-slate-200 pb-2"
                  role="img"
                  aria-label="Bar chart showing study actions over the past 14 days"
                >
                  {report.streak.history14Days.map((day, idx) => {
                    const heightPercent =
                      day.actions === 0
                        ? 8
                        : Math.max(
                            18,
                            Math.round((day.actions / maxDailyActions) * 100)
                          );
                    const colorClass =
                      day.intensity === 0
                        ? 'bg-slate-200'
                        : day.intensity === 1
                        ? 'bg-blue-300'
                        : day.intensity === 2
                        ? 'bg-blue-500'
                        : 'bg-blue-700';

                    return (
                      <div
                        key={day.date}
                        onMouseEnter={() => setHoveredDayIndex(idx)}
                        onMouseLeave={() => setHoveredDayIndex(null)}
                        title={`${day.date}: ${day.actions} study actions`}
                        className="flex h-full flex-col items-center justify-end"
                      >
                        <div
                          className={`w-full rounded-t-sm transition-all duration-200 ${colorClass}`}
                          style={{ height: `${heightPercent}%` }}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Date ticks (first, mid, today) */}
                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                  <span>{report.streak.history14Days[0]?.shortLabel}</span>
                  <span>{report.streak.history14Days[6]?.shortLabel}</span>
                  <span className="font-semibold text-slate-600">
                    Today ({report.streak.history14Days[13]?.shortLabel})
                  </span>
                </div>
              </div>
            </div>

            {/* Intensity Legend */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
              <span>Daily intensity</span>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-slate-200" />
                  <span>0</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-blue-300" />
                  <span>1–2</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-blue-500" />
                  <span>3–5</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-blue-700" />
                  <span>6+</span>
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Module-by-Module Completion & Quiz Breakdown */}
        <section aria-label="Module-by-module progress breakdown" className="space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Module-by-Module Breakdown
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Inspect lesson completion and quiz accuracy per module, or jump
              straight into any module workspace.
            </p>
          </div>

          <div className="space-y-5">
            {report.courses.map((course) => (
              <div
                key={course.courseId}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-4">
                  <div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {course.subject} · {course.completedModules}/
                      {course.totalModules} modules completed ·{' '}
                      {course.flashcardsMastered}/{course.flashcardsTotal} cards
                      mastered
                    </div>
                    <h3 className="mt-0.5 font-display text-base font-semibold text-slate-900">
                      {course.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-4 text-xs tabular-nums">
                    <span className="font-mono text-slate-700">
                      Quiz:{' '}
                      <strong>
                        {course.quizAccuracyPercent !== null
                          ? `${course.quizAccuracyPercent}%`
                          : '—'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCourseModule(course.courseId)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      <span>Open Course</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {course.modules.map((mod) => {
                    const lessonPercent =
                      mod.totalLessons === 0
                        ? 0
                        : Math.round(
                            (mod.completedLessons / mod.totalLessons) * 100
                          );
                    const isInProgress =
                      !mod.isCompleted && mod.completedLessons > 0;

                    return (
                      <div
                        key={mod.moduleId}
                        className="grid grid-cols-1 gap-4 px-6 py-4 md:grid-cols-12 md:items-center"
                      >
                        <div className="md:col-span-5">
                          <div className="font-mono text-[11px] font-semibold text-blue-700">
                            Module 0{mod.number}
                          </div>
                          <div className="mt-0.5 text-sm font-semibold text-slate-900">
                            {mod.title}
                          </div>
                        </div>

                        <div className="md:col-span-2 flex items-center gap-1.5 text-xs font-medium">
                          {mod.isCompleted ? (
                            <>
                              <CheckCircle2
                                className="h-4 w-4 text-emerald-600 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-emerald-800">Completed</span>
                            </>
                          ) : isInProgress ? (
                            <>
                              <Clock
                                className="h-4 w-4 text-amber-600 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-amber-800">In Progress</span>
                            </>
                          ) : (
                            <>
                              <Circle
                                className="h-4 w-4 text-slate-300 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-slate-500">Not Started</span>
                            </>
                          )}
                        </div>

                        <div className="md:col-span-2">
                          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                            <span>
                              {mod.completedLessons}/{mod.totalLessons} lessons
                            </span>
                            <span className="font-mono">{lessonPercent}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                mod.isCompleted
                                  ? 'bg-emerald-600'
                                  : 'bg-blue-700'
                              }`}
                              style={{ width: `${lessonPercent}%` }}
                            />
                          </div>
                        </div>

                        <div className="md:col-span-2 font-mono text-xs text-slate-700 tabular-nums">
                          {mod.quizAccuracyPercent !== null ? (
                            <span>
                              {mod.quizAccuracyPercent}%{' '}
                              <span className="text-slate-400">
                                ({mod.quizCorrect}/{mod.quizAnswered})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">
                              0/{mod.quizTotal} quiz
                            </span>
                          )}
                        </div>

                        <div className="md:col-span-1 flex md:justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenCourseModule(
                                course.courseId,
                                mod.firstLessonId || undefined
                              )
                            }
                            aria-label={`Open Module ${mod.number}: ${mod.title}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            <span>Open</span>
                            <ArrowRight
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
