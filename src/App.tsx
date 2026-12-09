import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SAMPLE_COURSES } from './data/sampleCourses';
import type {
  Course,
  CourseProgress,
  FlashcardRating,
  QuizQuestion,
} from './types/course';
import {
  clearLessonQuizAnswers,
  createEmptyProgress,
  loadStoredCourses,
  loadStoredProgress,
  markLabExplored,
  rateFlashcard,
  recordQuizAnswer,
  saveStoredCourses,
  saveStoredProgress,
  setModuleGeneratedQuiz,
  toggleLessonCompletion,
} from './utils/courseProgress';
import { deletePdfBinary } from './utils/pdfSessionStore';
import {
  buildProgressReport,
  getLocalDateKey,
  loadStudyLog,
  recordStudyActivity,
  saveStudyLog,
  type StudyActivityKind,
  type StudyActivityLog,
} from './utils/studyStats';
import { Header, type NavSection } from './components/Header';
import { CourseLibraryView } from './components/CourseLibraryView';
import { CourseWorkspace } from './components/CourseWorkspace';
import { ProgressDashboardView } from './components/ProgressDashboardView';

type ViewMode = 'library' | 'workspace' | 'progress';

export default function App() {
  const [customCourses, setCustomCourses] = useState<Course[]>(() =>
    loadStoredCourses()
  );
  const [progressMap, setProgressMap] = useState<Record<string, CourseProgress>>(
    () => loadStoredProgress()
  );
  const [studyLog, setStudyLog] = useState<StudyActivityLog>(() =>
    loadStudyLog()
  );
  const [activeCourseId, setActiveCourseId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const courseParam = params.get('course');
      if (courseParam) return courseParam;
      if (params.get('autostart') === '1') {
        return SAMPLE_COURSES[0]?.id ?? null;
      }
    }
    return null;
  });
  const [requestedLessonId, setRequestedLessonId] = useState<string | null>(
    null
  );
  const [workspaceLaunchKey, setWorkspaceLaunchKey] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('course') || params.get('autostart') === '1') {
        return 'workspace';
      }
      if (params.get('view') === 'progress') {
        return 'progress';
      }
    }
    return 'library';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (viewMode === 'workspace' && activeCourseId) {
      url.searchParams.set('course', activeCourseId);
      url.searchParams.delete('view');
    } else if (viewMode === 'progress') {
      url.searchParams.delete('course');
      url.searchParams.set('view', 'progress');
    } else {
      url.searchParams.delete('course');
      url.searchParams.delete('view');
    }
    window.history.replaceState({}, '', url.toString());
  }, [activeCourseId, viewMode]);

  const studioRef = useRef<HTMLElement | null>(null);
  const libraryRef = useRef<HTMLElement | null>(null);
  const labsRef = useRef<HTMLElement | null>(null);
  const progressRef = useRef<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allCourses = useMemo(
    () => [...customCourses, ...SAMPLE_COURSES],
    [customCourses]
  );

  const activeCourse = useMemo(
    () => allCourses.find((c) => c.id === activeCourseId) ?? null,
    [allCourses, activeCourseId]
  );

  const progressReport = useMemo(
    () => buildProgressReport(allCourses, progressMap, studyLog),
    [allCourses, progressMap, studyLog]
  );

  useEffect(() => {
    saveStoredCourses(customCourses);
  }, [customCourses]);

  useEffect(() => {
    saveStoredProgress(progressMap);
  }, [progressMap]);

  useEffect(() => {
    saveStudyLog(studyLog);
  }, [studyLog]);

  const logStudy = (kind: StudyActivityKind) => {
    const todayKey = getLocalDateKey();
    setStudyLog((prev) => recordStudyActivity(prev, todayKey, kind));
  };

  const updateCourseProgress = (
    courseId: string,
    updater: (prev: CourseProgress) => CourseProgress
  ) => {
    setProgressMap((prev) => {
      const current = prev[courseId] ?? createEmptyProgress();
      return {
        ...prev,
        [courseId]: updater(current),
      };
    });
  };

  const handleNavigate = (section: NavSection) => {
    if (section === 'progress') {
      setActiveCourseId(null);
      setRequestedLessonId(null);
      setViewMode('progress');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setActiveCourseId(null);
    setRequestedLessonId(null);
    setViewMode('library');
    window.setTimeout(() => {
      const target =
        section === 'studio'
          ? studioRef.current
          : section === 'labs'
          ? labsRef.current
          : libraryRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 40);
  };

  const handleUploadAction = () => {
    setActiveCourseId(null);
    setRequestedLessonId(null);
    setViewMode('library');
    window.setTimeout(() => {
      studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      fileInputRef.current?.click();
    }, 40);
  };

  const handleOpenCourse = (courseId: string, lessonId?: string) => {
    setActiveCourseId(courseId);
    setRequestedLessonId(lessonId ?? null);
    setWorkspaceLaunchKey((k) => k + 1);
    setViewMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCourseCreated = (course: Course) => {
    setCustomCourses((prev) => [course, ...prev]);
    setActiveCourseId(course.id);
    setRequestedLessonId(null);
    setViewMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteCourse = (courseId: string) => {
    setCustomCourses((prev) => prev.filter((c) => c.id !== courseId));
    void deletePdfBinary(courseId);
    if (activeCourseId === courseId) {
      setActiveCourseId(null);
      setRequestedLessonId(null);
      setViewMode('library');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header
        activeView={
          viewMode === 'workspace' && activeCourse
            ? 'workspace'
            : viewMode === 'progress'
            ? 'progress'
            : 'library'
        }
        onNavigate={handleNavigate}
        onUploadAction={handleUploadAction}
      />

      {viewMode === 'workspace' && activeCourse ? (
        <CourseWorkspace
          key={`${activeCourse.id}-${workspaceLaunchKey}`}
          course={activeCourse}
          progress={progressMap[activeCourse.id] ?? createEmptyProgress()}
          initialLessonId={requestedLessonId}
          onBack={() => {
            setActiveCourseId(null);
            setRequestedLessonId(null);
            setViewMode('library');
          }}
          onToggleLessonComplete={(lessonId) => {
            const current =
              progressMap[activeCourse.id] ?? createEmptyProgress();
            const willComplete = !current.completedLessonIds.includes(lessonId);
            updateCourseProgress(activeCourse.id, (prev) =>
              toggleLessonCompletion(prev, lessonId)
            );
            if (willComplete) {
              logStudy('lesson');
            }
          }}
          onMarkLabExplored={(lessonId) => {
            updateCourseProgress(activeCourse.id, (prev) =>
              markLabExplored(prev, lessonId)
            );
            logStudy('lab');
          }}
          onRateFlashcard={(cardId: string, rating: FlashcardRating) => {
            updateCourseProgress(activeCourse.id, (prev) =>
              rateFlashcard(prev, cardId, rating)
            );
            logStudy('flashcard');
          }}
          onAnswerQuiz={(questionId, selectedIndex) => {
            updateCourseProgress(activeCourse.id, (prev) =>
              recordQuizAnswer(prev, questionId, selectedIndex)
            );
            logStudy('quiz');
          }}
          onResetModuleQuiz={(questionIds: string[]) =>
            updateCourseProgress(activeCourse.id, (prev) =>
              clearLessonQuizAnswers(prev, questionIds)
            )
          }
          onSaveModuleQuiz={(moduleId: string, questions: QuizQuestion[]) => {
            updateCourseProgress(activeCourse.id, (prev) =>
              setModuleGeneratedQuiz(prev, moduleId, questions)
            );
            logStudy('quiz');
          }}
        />
      ) : viewMode === 'progress' ? (
        <ProgressDashboardView
          report={progressReport}
          onBackToLibrary={() => {
            setActiveCourseId(null);
            setRequestedLessonId(null);
            setViewMode('library');
          }}
          onOpenCourseModule={(courseId, lessonId) =>
            handleOpenCourse(courseId, lessonId)
          }
        />
      ) : (
        <CourseLibraryView
          courses={allCourses}
          progressMap={progressMap}
          completedModulesCount={progressReport.totalCompletedModules}
          totalModulesCount={progressReport.totalModules}
          currentStreakDays={progressReport.streak.currentStreak}
          onOpenCourse={(courseId) => handleOpenCourse(courseId)}
          onOpenProgress={() => {
            setViewMode('progress');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCourseCreated={handleCourseCreated}
          onDeleteCourse={handleDeleteCourse}
          studioRef={studioRef}
          libraryRef={libraryRef}
          labsRef={labsRef}
          progressRef={progressRef}
          fileInputRef={fileInputRef}
        />
      )}
    </div>
  );
}
