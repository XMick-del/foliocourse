import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  ListChecks,
  Menu,
  MessageSquare,
  X,
} from 'lucide-react';
import type {
  Course,
  CourseProgress,
  FlashcardRating,
  QuizQuestion,
} from '../types/course';
import {
  getAllLessons,
  getCourseStats,
  getModuleQuizQuestions,
} from '../utils/courseProgress';
import { loadPdfBinary } from '../utils/pdfSessionStore';
import { InteractiveLabRenderer } from './InteractiveLabRenderer';
import { FlashcardDeck } from './FlashcardDeck';
import { QuizPanel } from './QuizPanel';
import { CourseTutorPanel } from './CourseTutorPanel';

type LessonTab = 'walkthrough' | 'flashcards' | 'quiz';

interface CourseWorkspaceProps {
  course: Course;
  progress: CourseProgress;
  initialLessonId?: string | null;
  onBack: () => void;
  onToggleLessonComplete: (lessonId: string) => void;
  onMarkLabExplored: (lessonId: string) => void;
  onRateFlashcard: (cardId: string, rating: FlashcardRating) => void;
  onAnswerQuiz: (questionId: string, selectedIndex: number) => void;
  onResetModuleQuiz: (questionIds: string[]) => void;
  onSaveModuleQuiz: (moduleId: string, questions: QuizQuestion[]) => void;
}

export const CourseWorkspace: React.FC<CourseWorkspaceProps> = ({
  course,
  progress,
  initialLessonId,
  onBack,
  onToggleLessonComplete,
  onMarkLabExplored,
  onRateFlashcard,
  onAnswerQuiz,
  onResetModuleQuiz,
  onSaveModuleQuiz,
}) => {
  const allLessons = useMemo(() => getAllLessons(course), [course]);
  const [activeLessonId, setActiveLessonId] = useState<string>(
    initialLessonId && allLessons.some((l) => l.id === initialLessonId)
      ? initialLessonId
      : progress.lastOpenedLessonId &&
        allLessons.some((l) => l.id === progress.lastOpenedLessonId)
      ? progress.lastOpenedLessonId
      : allLessons[0]?.id ?? ''
  );
  const [activeTab, setActiveTab] = useState<LessonTab>('walkthrough');
  const [stepIndex, setStepIndex] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(true);
  const [mobileTutorOpen, setMobileTutorOpen] = useState(false);
  const [pdfBase64, setPdfBase64] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadPdfBinary(course.id).then((data) => {
      if (active) setPdfBase64(data);
    });
    return () => {
      active = false;
    };
  }, [course.id]);

  const activeLesson = useMemo(
    () => allLessons.find((l) => l.id === activeLessonId) ?? allLessons[0],
    [allLessons, activeLessonId]
  );

  const activeModule = useMemo(
    () =>
      course.modules.find((m) =>
        m.lessons.some((l) => l.id === activeLesson?.id)
      ) ?? course.modules[0],
    [course.modules, activeLesson]
  );

  const moduleQuizQuestions = useMemo(() => {
    if (!activeModule) return [];
    return getModuleQuizQuestions(activeModule, progress);
  }, [activeModule, progress]);

  const isCustomModuleQuiz = Boolean(
    activeModule &&
      progress.generatedModuleQuizzes?.[activeModule.id] &&
      progress.generatedModuleQuizzes[activeModule.id].length > 0
  );

  const stats = useMemo(
    () => getCourseStats(course, progress),
    [course, progress]
  );

  if (!activeLesson || !activeModule) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 text-center">
        <p className="text-slate-600">This course has no lessons yet.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
        >
          Back to Library
        </button>
      </div>
    );
  }

  const isLessonComplete = progress.completedLessonIds.includes(
    activeLesson.id
  );
  const currentLessonIdx = allLessons.findIndex(
    (l) => l.id === activeLesson.id
  );
  const nextLesson =
    currentLessonIdx >= 0 && currentLessonIdx < allLessons.length - 1
      ? allLessons[currentLessonIdx + 1]
      : null;

  const safeStepIdx = Math.min(
    stepIndex,
    Math.max(0, activeLesson.steps.length - 1)
  );
  const activeStep = activeLesson.steps[safeStepIdx];

  const selectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setStepIndex(0);
    setActiveTab('walkthrough');
    setMobileNavOpen(false);
  };

  const handleJumpToConcept = (stepId?: string) => {
    setActiveTab('walkthrough');
    if (stepId) {
      const idx = activeLesson.steps.findIndex((s) => s.id === stepId);
      if (idx >= 0) setStepIndex(idx);
    }
  };

  return (
    <div className="min-h-[calc(100vh-61px)] bg-slate-50">
      {/* Workspace Context Bar */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Course Library</span>
              </button>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="truncate text-xs text-slate-500">
                {course.sourceFilename} · {course.sourcePages} pages
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-xl font-bold text-slate-900 sm:text-2xl truncate">
              {course.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                {stats.completionPercent}% Complete
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {stats.completedLessons}/{stats.totalLessons} lessons ·{' '}
                {stats.masteredFlashcards}/{stats.totalFlashcards} cards
              </div>
            </div>
            <div className="hidden sm:block h-2 w-24 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-blue-700 transition-all duration-300"
                style={{ width: `${stats.completionPercent}%` }}
              />
            </div>

            {/* Desktop AI Tutor Sidebar Toggle */}
            <button
              type="button"
              onClick={() => setTutorOpen((o) => !o)}
              aria-expanded={tutorOpen}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tutorOpen
                  ? 'border-blue-200 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tutorOpen ? 'Hide AI Tutor' : 'Open AI Tutor'}</span>
            </button>

            {/* Mobile Controls */}
            <button
              type="button"
              onClick={() => setMobileTutorOpen((o) => !o)}
              aria-expanded={mobileTutorOpen}
              className="inline-flex lg:hidden items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AI Tutor</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              aria-expanded={mobileNavOpen}
              aria-label="Toggle course syllabus"
              className="inline-flex lg:hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {mobileNavOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Syllabus</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main 3-Zone Workspace */}
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-6 py-7 lg:grid-cols-12 items-start">
        {/* Left Rail: Curriculum Navigator */}
        <aside
          aria-label="Course Curriculum"
          className={`lg:col-span-3 space-y-5 ${
            mobileNavOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Curriculum Roadmap
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {course.overview}
            </p>

            <div className="mt-5 space-y-5">
              {course.modules.map((mod) => (
                <div key={mod.id} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-display text-xs font-semibold text-slate-900">
                      0{mod.number}. {mod.title}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {mod.lessons.map((lesson) => {
                      const isActive = lesson.id === activeLesson.id;
                      const isDone = progress.completedLessonIds.includes(
                        lesson.id
                      );
                      return (
                        <li key={lesson.id}>
                          <button
                            type="button"
                            onClick={() => selectLesson(lesson.id)}
                            className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-blue-50 text-blue-900 font-semibold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                                isDone
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : isActive
                                  ? 'border-blue-700 bg-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isDone && (
                                <Check
                                  className="h-2.5 w-2.5"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block leading-snug">
                                {lesson.title}
                              </span>
                              <span className="mt-0.5 block font-mono text-[11px] font-normal text-slate-400 tabular-nums">
                                {lesson.durationMinutes} min ·{' '}
                                {lesson.lab.kind === 'parameter_sandbox'
                                  ? 'Simulator'
                                  : lesson.lab.kind === 'process_flow'
                                  ? 'Flow Lab'
                                  : lesson.lab.kind === 'comparison_matrix'
                                  ? 'Matrix Lab'
                                  : 'Case Lab'}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {course.learningOutcomes.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="font-display text-xs font-semibold text-slate-900">
                Learning Outcomes
              </h3>
              <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-600">
                {course.learningOutcomes.map((outcome, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="font-mono text-blue-700">·</span>
                    <span>{outcome}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        {/* Mobile AI Tutor Drawer Overlay */}
        {mobileTutorOpen && (
          <div className="fixed inset-x-0 top-[61px] bottom-0 z-40 overflow-y-auto bg-slate-900/30 p-4 backdrop-blur-xs lg:hidden">
            <div className="mx-auto max-w-lg">
              <CourseTutorPanel
                course={course}
                lesson={activeLesson}
                pdfBase64={pdfBase64}
                onCloseMobile={() => setMobileTutorOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Center Main Lesson Stage */}
        <main
          className={`${
            tutorOpen ? 'lg:col-span-6' : 'lg:col-span-9'
          } space-y-6`}
        >
          {/* Lesson Header + Action */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="text-xs text-slate-500 tabular-nums">
                  Module 0{activeModule.number} · Lesson {currentLessonIdx + 1}{' '}
                  of {allLessons.length} · {activeLesson.durationMinutes} min
                </div>
                <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-900">
                  {activeLesson.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {activeLesson.summary}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onToggleLessonComplete(activeLesson.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isLessonComplete
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isLessonComplete ? 'Lesson Completed' : 'Mark Lesson Complete'}
                </span>
              </button>
            </div>

            {/* Segmented Mode Tabs */}
            <div
              role="tablist"
              aria-label="Lesson learning modes"
              className="mt-6 flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'walkthrough'}
                onClick={() => setActiveTab('walkthrough')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'walkthrough'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Walkthrough & Lab</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'flashcards'}
                onClick={() => setActiveTab('flashcards')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'flashcards'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Flashcards ({activeLesson.flashcards.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'quiz'}
                onClick={() => setActiveTab('quiz')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'quiz'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Module Quiz ({moduleQuizQuestions.length})</span>
              </button>
            </div>
          </div>

          {/* Active Tab Body */}
          {activeTab === 'walkthrough' && (
            <div className="space-y-6">
              {activeStep && (
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                        Step {safeStepIdx + 1} of {activeLesson.steps.length}
                      </span>
                      {activeStep.sourcePage && (
                        <span className="text-xs text-slate-500">
                          · {activeStep.sourcePage}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safeStepIdx === 0}
                        onClick={() =>
                          setStepIndex((i) => Math.max(0, i - 1))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        disabled={safeStepIdx >= activeLesson.steps.length - 1}
                        onClick={() =>
                          setStepIndex((i) =>
                            Math.min(activeLesson.steps.length - 1, i + 1)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
                      >
                        <span>Next Step</span>
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex gap-1.5">
                    {activeLesson.steps.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        aria-label={`Jump to step ${idx + 1}: ${s.title}`}
                        onClick={() => setStepIndex(idx)}
                        className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                          idx === safeStepIdx
                            ? 'bg-blue-700'
                            : idx < safeStepIdx
                            ? 'bg-blue-200'
                            : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="mt-5">
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      {activeStep.title}
                    </h3>
                    <p className="mt-2.5 max-w-[72ch] text-[15px] leading-relaxed text-slate-700">
                      {activeStep.explanation}
                    </p>

                    {activeStep.formulaOrSnippet && (
                      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 font-mono text-xs text-slate-800 overflow-x-auto">
                        {activeStep.formulaOrSnippet}
                      </div>
                    )}

                    <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50/50 px-4 py-3 text-sm text-slate-800">
                      <span className="font-semibold text-blue-900">
                        Key Takeaway:{' '}
                      </span>
                      <span>{activeStep.keyTakeaway}</span>
                    </div>
                  </div>
                </div>
              )}

              <InteractiveLabRenderer
                lab={activeLesson.lab}
                onInteract={() => onMarkLabExplored(activeLesson.id)}
              />

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4">
                <div className="text-xs text-slate-500">
                  Test your retention next with{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('flashcards')}
                    className="font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Flashcards
                  </button>{' '}
                  or the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('quiz')}
                    className="font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Module Quiz
                  </button>
                  .
                </div>
                {nextLesson && (
                  <button
                    type="button"
                    onClick={() => selectLesson(nextLesson.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Next Lesson: {nextLesson.title}</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === 'flashcards' && (
            <FlashcardDeck
              cards={activeLesson.flashcards}
              ratings={progress.flashcardRatings}
              onRate={onRateFlashcard}
            />
          )}

          {activeTab === 'quiz' && (
            <QuizPanel
              courseTitle={course.title}
              module={activeModule}
              questions={moduleQuizQuestions}
              isCustomGenerated={isCustomModuleQuiz}
              documentDigest={course.documentDigest || course.overview}
              pdfBase64={pdfBase64}
              answers={progress.quizAnswers}
              onSelectAnswer={onAnswerQuiz}
              onResetQuiz={onResetModuleQuiz}
              onSaveGeneratedQuiz={onSaveModuleQuiz}
              onJumpToConcept={handleJumpToConcept}
            />
          )}
        </main>

        {/* Right Docked Sticky AI Tutor Sidebar (Desktop) */}
        {tutorOpen && (
          <aside
            aria-label="AI Course Tutor Sidebar"
            className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20"
          >
            <CourseTutorPanel
              course={course}
              lesson={activeLesson}
              pdfBase64={pdfBase64}
            />
          </aside>
        )}
      </div>
    </div>
  );
};
