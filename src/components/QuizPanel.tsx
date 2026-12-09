import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Award,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import type { CourseModule, QuizQuestion } from '../types/course';
import { calculateQuizSummary } from '../utils/courseProgress';

interface QuizPanelProps {
  courseTitle: string;
  module: CourseModule;
  questions: QuizQuestion[];
  isCustomGenerated: boolean;
  documentDigest: string;
  pdfBase64?: string | null;
  answers: Record<string, number>;
  onSelectAnswer: (questionId: string, optionIndex: number) => void;
  onResetQuiz: (questionIds: string[]) => void;
  onSaveGeneratedQuiz: (moduleId: string, questions: QuizQuestion[]) => void;
  onJumpToConcept: (stepId?: string) => void;
}

export const QuizPanel: React.FC<QuizPanelProps> = ({
  courseTitle,
  module,
  questions,
  isCustomGenerated,
  documentDigest,
  pdfBase64,
  answers,
  onSelectAnswer,
  onResetQuiz,
  onSaveGeneratedQuiz,
  onJumpToConcept,
}) => {
  const [questionFormat, setQuestionFormat] = useState<
    'mixed' | 'multiple_choice' | 'true_false'
  >('mixed');
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const summary = calculateQuizSummary(questions, answers);

  const moduleContent = module.lessons
    .map(
      (l) =>
        `Lesson: ${l.title}\nSummary: ${l.summary}\n${l.steps
          .map(
            (s) =>
              `- ${s.title}${s.sourcePage ? ` (${s.sourcePage})` : ''}: ${s.explanation} Takeaway: ${s.keyTakeaway}`
          )
          .join('\n')}`
    )
    .join('\n\n');

  const handleGenerateModuleQuiz = async () => {
    setGenError(null);
    setIsGenerating(true);

    try {
      const res = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle,
          moduleId: module.id,
          moduleTitle: module.title,
          moduleObjective: module.objective,
          moduleContent,
          documentDigest,
          pdfBase64: pdfBase64 || undefined,
          questionFormat,
          count: questionCount,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            (res.status === 503
              ? 'The AI model is temporarily experiencing high demand. Please try again in a few seconds.'
              : 'Could not generate module quiz.')
        );
      }
      if (!Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error('No questions were returned for this module.');
      }

      onSaveGeneratedQuiz(module.id, data.questions);
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : 'Failed to generate module quiz from PDF.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Interactive Module Quiz Generator Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Module Quiz Generator</span>
            </div>
            <h3 className="mt-1 font-display text-base font-semibold text-slate-900">
              0{module.number}. {module.title}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Analyze the parsed PDF to generate custom multiple-choice or true/false checks for this module.
            </p>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={() => void handleGenerateModuleQuiz()}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating
              ? 'Generating Quiz...'
              : isCustomGenerated
              ? 'Regenerate Module Quiz'
              : 'Generate Module Quiz'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <div className="mb-1 text-[11px] font-semibold text-slate-600">
                Question Format
              </div>
              <div
                role="group"
                aria-label="Question format"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(
                  [
                    { id: 'mixed', label: 'Mixed' },
                    { id: 'multiple_choice', label: 'Multiple Choice' },
                    { id: 'true_false', label: 'True / False' },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setQuestionFormat(fmt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      questionFormat === fmt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 text-[11px] font-semibold text-slate-600">
                Question Count
              </div>
              <div
                role="group"
                aria-label="Question count"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              >
                {[3, 5, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQuestionCount(n)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      questionCount === n
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            {isCustomGenerated
              ? `Showing ${questions.length} generated module questions`
              : `Showing ${questions.length} module baseline questions`}
          </div>
        </div>

        {isGenerating && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900"
          >
            Analyzing PDF concepts for 0{module.number}. {module.title} and building questions...
          </div>
        )}

        {genError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{genError}</span>
          </div>
        )}
      </div>

      {/* Completion Score Summary Card */}
      {summary.isComplete ? (
        <div
          data-testid="quiz-completion-summary"
          className="rounded-xl border border-blue-200 bg-blue-50/50 p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white">
                <Award className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-semibold text-blue-800">
                  Module Quiz Complete · {summary.verdict}
                </div>
                <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
                  {summary.correct} / {summary.total} Correct ({summary.percent}%)
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Review any missed explanations below, retake this set, or generate a fresh quiz from the PDF.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onResetQuiz(questions.map((q) => q.id))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retake Quiz</span>
              </button>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerateModuleQuiz()}
                className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Generate Fresh Set
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
          <div className="text-xs text-slate-600 tabular-nums">
            <span className="font-semibold text-slate-900">
              {summary.correct} / {summary.total}
            </span>{' '}
            correct · {summary.answered} of {summary.total} answered
          </div>
          {summary.answered > 0 && (
            <button
              type="button"
              onClick={() => onResetQuiz(questions.map((q) => q.id))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Answers</span>
            </button>
          )}
        </div>
      )}

      {/* Question List */}
      {questions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No questions yet for this module. Click &ldquo;Generate Module Quiz&rdquo; above to create questions from the PDF.
        </div>
      ) : (
        questions.map((q, qIdx) => {
          const selected = answers[q.id];
          const hasAnswered = selected !== undefined;
          const isCorrect = selected === q.correctIndex;
          const formatLabel =
            q.questionType === 'true_false' || q.options.length === 2
              ? 'True / False'
              : 'Multiple Choice';

          return (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  Question {qIdx + 1} of {questions.length} · {formatLabel}
                </span>
                {q.sourcePage && (
                  <span className="font-mono">{q.sourcePage}</span>
                )}
              </div>

              <h4 className="mt-2 font-display text-base font-semibold text-slate-900">
                {q.question}
              </h4>

              <div
                className={`mt-4 ${
                  q.options.length === 2
                    ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
                    : 'space-y-2.5'
                }`}
              >
                {q.options.map((opt, optIdx) => {
                  let btnStyle =
                    'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-800';
                  if (hasAnswered) {
                    if (optIdx === q.correctIndex) {
                      btnStyle =
                        'border-emerald-500 bg-emerald-50/70 text-emerald-950 font-medium';
                    } else if (optIdx === selected) {
                      btnStyle = 'border-rose-400 bg-rose-50/70 text-rose-950';
                    } else {
                      btnStyle = 'border-slate-200 bg-slate-50/40 text-slate-400';
                    }
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={hasAnswered}
                      onClick={() => onSelectAnswer(q.id, optIdx)}
                      className={`flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
                    >
                      <span className="mt-0.5 font-mono text-xs font-semibold text-slate-500">
                        {String.fromCharCode(65 + optIdx)}.
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {hasAnswered && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                      isCorrect ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{isCorrect ? 'Correct' : 'Incorrect'}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">
                    {q.explanation}
                  </p>
                  {!isCorrect && (
                    <button
                      type="button"
                      onClick={() => onJumpToConcept(q.relatedStepId)}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      <span>Review Concept in Walkthrough</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
