import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Download,
  FileText,
  Search,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Course, CourseDepth, CourseProgress } from '../types/course';
import { getCourseStats } from '../utils/courseProgress';
import {
  formatFileSize,
  getDepthDescription,
  hasPdfMagicHeader,
  uint8ArrayToBase64,
  validatePdfMetadata,
} from '../utils/pdfValidation';
import { buildSamplePdfBytes } from '../utils/samplePdf';

interface CourseLibraryViewProps {
  courses: Course[];
  progressMap: Record<string, CourseProgress>;
  completedModulesCount: number;
  totalModulesCount: number;
  currentStreakDays: number;
  onOpenCourse: (courseId: string) => void;
  onOpenProgress: () => void;
  onCourseCreated: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
  studioRef: React.RefObject<HTMLElement | null>;
  libraryRef: React.RefObject<HTMLElement | null>;
  labsRef: React.RefObject<HTMLElement | null>;
  progressRef: React.RefObject<HTMLElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

export const CourseLibraryView: React.FC<CourseLibraryViewProps> = ({
  courses,
  progressMap,
  completedModulesCount,
  totalModulesCount,
  currentStreakDays,
  onOpenCourse,
  onOpenProgress,
  onCourseCreated,
  onDeleteCourse,
  studioRef,
  libraryRef,
  labsRef,
  progressRef,
  fileInputRef,
}) => {
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    base64: string;
  } | null>(null);
  const [depth, setDepth] = useState<CourseDepth>('standard');
  const [focusGoal, setFocusGoal] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('All');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const stageTimerRef = useRef<number | null>(null);

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(courses.map((c) => c.subject)));
    return ['All', ...unique];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      const matchesSubject =
        subjectFilter === 'All' || c.subject === subjectFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.sourceFilename.toLowerCase().includes(q);
      return matchesSubject && matchesSearch;
    });
  }, [courses, searchQuery, subjectFilter]);

  const aggregateStats = useMemo(() => {
    let completedLessons = 0;
    let totalLessons = 0;
    let masteredCards = 0;
    let totalCards = 0;
    let correctAnswers = 0;
    let totalQuestions = 0;

    for (const c of courses) {
      const s = getCourseStats(c, progressMap[c.id]);
      completedLessons += s.completedLessons;
      totalLessons += s.totalLessons;
      masteredCards += s.masteredFlashcards;
      totalCards += s.totalFlashcards;
      correctAnswers += s.correctQuestions;
      totalQuestions += s.totalQuestions;
    }

    return {
      completedLessons,
      totalLessons,
      masteredCards,
      totalCards,
      correctAnswers,
      totalQuestions,
    };
  }, [courses, progressMap]);

  const processPdfFile = async (file: File) => {
    setUploadError(null);
    const metaCheck = validatePdfMetadata(file.name, file.type, file.size);
    if (!metaCheck.valid) {
      setSelectedFile(null);
      setUploadError(metaCheck.error ?? 'Invalid PDF file.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (!hasPdfMagicHeader(bytes)) {
        setSelectedFile(null);
        setUploadError(
          'This file does not appear to be a valid PDF document (missing %PDF- header).'
        );
        return;
      }
      const base64 = uint8ArrayToBase64(bytes);
      setSelectedFile({
        name: file.name,
        size: file.size,
        base64,
      });
    } catch {
      setUploadError('Could not read the selected file. Please try again.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processPdfFile(file);
    }
  };

  const handleLoadSamplePdf = () => {
    const bytes = buildSamplePdfBytes();
    const base64 = uint8ArrayToBase64(bytes);
    setUploadError(null);
    setSelectedFile({
      name: 'Thermodynamic_Cycles_Carnot_Brief.pdf',
      size: bytes.byteLength,
      base64,
    });
  };

  const handleDownloadSamplePdf = () => {
    const bytes = buildSamplePdfBytes();
    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/pdf',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Thermodynamic_Cycles_Carnot_Brief.pdf';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleGenerateCourse = async () => {
    if (!selectedFile) {
      setUploadError('Select or drop a PDF document before generating a course.');
      return;
    }

    setUploadError(null);
    setIsGenerating(true);
    const stages = [
      'Inspecting PDF pages and key equations...',
      'Structuring curriculum modules and walkthroughs...',
      'Building interactive simulations and assessment checks...',
    ];
    let stageIdx = 0;
    setGenerationStage(stages[0]);
    stageTimerRef.current = window.setInterval(() => {
      stageIdx = (stageIdx + 1) % stages.length;
      setGenerationStage(stages[stageIdx]);
    }, 3200);

    try {
      const res = await fetch('/api/generate-course', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: selectedFile.name,
          base64Data: selectedFile.base64,
          sizeBytes: selectedFile.size,
          depth,
          focusGoal: focusGoal.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            (res.status === 503
              ? 'The AI model is temporarily experiencing high demand. Please wait a few seconds and try again.'
              : 'Failed to generate course from PDF.')
        );
      }

      const { savePdfBinary } = await import('../utils/pdfSessionStore');
      await savePdfBinary(data.course.id, selectedFile.base64);

      onCourseCreated(data.course);
      setSelectedFile(null);
      setFocusGoal('');
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while building the course.'
      );
    } finally {
      if (stageTimerRef.current) {
        window.clearInterval(stageTimerRef.current);
        stageTimerRef.current = null;
      }
      setIsGenerating(false);
      setGenerationStage('');
    }
  };

  return (
    <div className="bg-slate-50">
      {/* Section 1: Hero + PDF Ingestion Studio */}
      <section
        ref={studioRef}
        id="studio"
        className="border-b border-slate-200 bg-white"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-12 lg:grid-cols-12 items-stretch">
          {/* Left Column: Editorial Headline + Interactive Upload Studio */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-semibold text-blue-700">
                Interactive Course Studio
              </p>
              <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl leading-[1.1]">
                Turn any PDF into an interactive course.
              </h1>
              <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600">
                Upload a research paper, textbook chapter, or technical manual.
                FolioCourse converts static pages into guided walkthroughs, live
                parameter simulations, flashcards, and quizzes.
              </p>
            </div>

            {/* PDF Dropzone & Generation Controls */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-lg border-2 border-dashed p-5 transition-colors ${
                  isDragging
                    ? 'border-blue-600 bg-blue-50/60'
                    : 'border-slate-300 bg-white'
                }`}
              >
                <input
                  ref={fileInputRef}
                  id="pdf-file-input"
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                      {selectedFile ? (
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Upload className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-semibold text-slate-900 ${
                          selectedFile ? 'truncate' : 'leading-snug'
                        }`}
                      >
                        {selectedFile
                          ? selectedFile.name
                          : 'Drop any PDF here, or choose a file'}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {selectedFile
                          ? `${formatFileSize(selectedFile.size)} · Ready to transform`
                          : 'PDF documents up to 20 MB'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {selectedFile ? 'Replace PDF' : 'Browse PDF'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Depth Segmented Control & Focus Goal */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 items-end">
                <div className="sm:col-span-6">
                  <div className="mb-1.5 text-xs font-semibold text-slate-700">
                    Course Depth
                  </div>
                  <div
                    role="group"
                    aria-label="Course depth"
                    className="grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1"
                  >
                    {(['quick', 'standard', 'deep'] as CourseDepth[]).map(
                      (d) => {
                        const info = getDepthDescription(d);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDepth(d)}
                            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              depth === d
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {info.label.split(' ')[0]}
                          </button>
                        );
                      }
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {getDepthDescription(depth).modulesHint} ·{' '}
                    {getDepthDescription(depth).detail}
                  </p>
                </div>

                <div className="sm:col-span-6">
                  <label
                    htmlFor="focus-goal-input"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Focus Goal (Optional)
                  </label>
                  <input
                    id="focus-goal-input"
                    type="text"
                    value={focusGoal}
                    onChange={(e) => setFocusGoal(e.target.value)}
                    placeholder="e.g., Emphasize derivations & exam edge cases"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Validation / API Error */}
              {uploadError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{uploadError}</span>
                </div>
              )}

              {/* Loading Stage Feedback */}
              {isGenerating && (
                <div
                  role="status"
                  className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900"
                >
                  {generationStage || 'Generating interactive course...'}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleLoadSamplePdf}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Load Sample Physics PDF
                  </button>
                  <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadSamplePdf}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download Sample PDF</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => void handleGenerateCourse()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>
                    {isGenerating ? 'Building Course...' : 'Generate Course'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Editorial Hero Visual */}
          <div className="lg:col-span-5">
            <div className="relative h-64 lg:h-full min-h-[320px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {!failedImages['hero'] ? (
                <img
                  src="/src/assets/images/hero_studio_desk_1796836899058.jpg"
                  alt="Printed manuscript pages paired with structured study cards on an architectural desk"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setFailedImages((prev) => ({ ...prev, hero: true }))
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-slate-100 p-8 text-center">
                  <BookOpen
                    className="h-10 w-10 text-blue-700"
                    aria-hidden="true"
                  />
                  <span className="mt-3 font-display text-base font-semibold text-slate-800">
                    FolioCourse Studio
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent p-6 text-white">
                <p className="text-xs font-medium text-blue-200">
                  Every uploaded PDF includes
                </p>
                <p className="mt-1 font-display text-base font-semibold">
                  Step walkthroughs · Live simulations · Recall decks · Grounded tutor
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Course Library */}
      <section ref={libraryRef} id="library" className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Course Library
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Open a curated interactive course below or launch one generated from your own PDF.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="course-search-input" className="sr-only">
                Search courses
              </label>
              <input
                id="course-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search courses..."
                className="w-56 rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Filter courses by subject"
              className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
            >
              {subjects.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubjectFilter(subj)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    subjectFilter === subj
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="mt-8 rounded-xl border border-slate-200 bg-white p-12 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No courses match your current filter
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Clear your search query or upload a new PDF above.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSubjectFilter('All');
              }}
              className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredCourses.map((course) => {
              const stats = getCourseStats(course, progressMap[course.id]);
              return (
                <article
                  key={course.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
                >
                  {/* Cover visual */}
                  <div className="relative h-44 w-full overflow-hidden border-b border-slate-100 bg-slate-100">
                    {course.coverImage && !failedImages[course.id] ? (
                      <img
                        src={course.coverImage}
                        alt={`${course.title} illustration`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [course.id]: true,
                          }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-slate-100 via-blue-50/70 to-slate-100 p-5">
                        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                          <span>{course.subject}</span>
                          <span className="font-mono">{course.sourcePages}p</span>
                        </div>
                        <div className="font-display text-lg font-bold text-slate-800 line-clamp-2">
                          {course.title}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      {/* Zero-pill unboxed metadata */}
                      <div className="text-xs text-slate-500 tabular-nums">
                        {course.subject} · {course.modules.length} modules ·{' '}
                        {stats.totalMinutes} min
                      </div>
                      <h3 className="mt-2 font-display text-lg font-semibold leading-snug text-slate-900">
                        {course.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 line-clamp-2">
                        {course.subtitle}
                      </p>
                    </div>

                    <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                          <span>
                            {stats.completedLessons}/{stats.totalLessons} lessons
                          </span>
                          <span className="font-mono font-semibold text-slate-800">
                            {stats.completionPercent}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-blue-700 transition-all duration-300"
                            style={{ width: `${stats.completionPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenCourse(course.id)}
                          aria-label={`${
                            stats.completedLessons > 0 ? 'Continue' : 'Open'
                          } ${course.title}`}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <span>
                            {stats.completedLessons > 0
                              ? 'Continue Course'
                              : 'Open Course'}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>

                        {!course.isSample && (
                          <button
                            type="button"
                            onClick={() => onDeleteCourse(course.id)}
                            aria-label={`Delete ${course.title}`}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Interactive Labs Showcase */}
      <section
        ref={labsRef}
        id="labs"
        className="border-t border-slate-200 bg-white py-12"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Four Interactive Lab Engines Built From Every PDF
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Instead of passive summaries, FolioCourse matches each lesson to a
              hands-on interactive simulation.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="font-mono text-xs font-semibold text-blue-700">
                01. Parameter Sandbox
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                Live Equation & Curve Explorer
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Manipulate variables with real-time sliders to watch coordinate
                curves and equilibrium states respond instantaneously.
              </p>
              <button
                type="button"
                onClick={() => onOpenCourse('sample_bohr_effect')}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try Hemoglobin Lab</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="font-mono text-xs font-semibold text-blue-700">
                02. Process Flow
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                System Sequence & Fault Injection
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Step through multi-stage biological, legal, or software
                pipelines and inject failures to inspect downstream impact.
              </p>
              <button
                type="button"
                onClick={() => onOpenCourse('sample_bohr_effect')}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <span>Explore Gas Loop</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="font-mono text-xs font-semibold text-blue-700">
                03. Comparison Matrix
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                Weighted Trade-Off Ranker
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Tune priority weights across engineering or strategic criteria
                to dynamically rank competing architectures.
              </p>
              <button
                type="button"
                onClick={() => onOpenCourse('sample_transformers')}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <span>Open Attention Matrix</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
              <div className="font-mono text-xs font-semibold text-blue-700">
                04. Case Lab
              </div>
              <h3 className="mt-2 font-display text-base font-semibold text-slate-900">
                Staged Decision Simulator
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                Predict outcomes from quantitative clues in multi-stage boardroom
                or clinical scenarios before revealing resolutions.
              </p>
              <button
                type="button"
                onClick={() => onOpenCourse('sample_saas_economics')}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <span>Launch SaaS Triage</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Aggregate Learning Progress */}
      <section
        ref={progressRef}
        id="progress"
        className="border-t border-slate-200 bg-slate-50 py-12"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Your Mastery Progress
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Saved automatically in your browser across all courses ·{' '}
                <span className="font-medium text-slate-800">
                  {currentStreakDays}{' '}
                  {currentStreakDays === 1 ? 'day' : 'days'} study streak
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenProgress}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View Detailed Breakdown</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Modules Completed
              </div>
              <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {completedModulesCount}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  / {totalModulesCount}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Lessons Completed
              </div>
              <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {aggregateStats.completedLessons}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  / {aggregateStats.totalLessons}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Flashcards Mastered
              </div>
              <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {aggregateStats.masteredCards}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  / {aggregateStats.totalCards}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="text-xs font-medium text-slate-500">
                Quiz Accuracy
              </div>
              <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                {aggregateStats.correctAnswers}
                <span className="ml-1.5 text-sm font-normal text-slate-400">
                  / {aggregateStats.totalQuestions}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-xs text-slate-500">
          <span>FolioCourse · Interactive PDF-to-Course Studio</span>
          <span>Local progress persists across reloads</span>
        </div>
      </footer>
    </div>
  );
};
