import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, BookOpen, Send, Trash2, X } from 'lucide-react';
import type { Course, Lesson, TutorMessage } from '../types/course';

interface CourseTutorPanelProps {
  course: Course;
  lesson: Lesson;
  pdfBase64?: string | null;
  onCloseMobile?: () => void;
}

const STARTER_PROMPTS = [
  'Summarize the core idea from the PDF in 3 bullets',
  'Give me a real-world analogy for this lesson',
  'What exam or real-world mistakes happen most here?',
];

export const CourseTutorPanel: React.FC<CourseTutorPanelProps> = ({
  course,
  lesson,
  pdfBase64,
  onCloseMobile,
}) => {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const lessonContext = [
    `Lesson Summary: ${lesson.summary}`,
    ...lesson.steps.map(
      (s, idx) =>
        `Step ${idx + 1} (${s.title}${s.sourcePage ? `, ${s.sourcePage}` : ''}): ${s.explanation} Key takeaway: ${s.keyTakeaway}`
    ),
    `Interactive Lab (${lesson.lab.title}): ${lesson.lab.summary}`,
  ].join('\n\n');

  const sendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed) {
      setError('Please enter a question before asking the tutor.');
      return;
    }

    setError(null);
    const userMsg: TutorMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/tutor-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: course.title,
          sourceFilename: course.sourceFilename,
          lessonTitle: lesson.title,
          lessonContext,
          documentDigest: course.documentDigest || course.overview,
          pdfBase64: pdfBase64 || undefined,
          history: nextHistory,
          question: trimmed,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            (res.status === 503
              ? 'The AI tutor is temporarily experiencing high demand. Please try again in a few seconds.'
              : 'Could not reach the course tutor.')
        );
      }

      const tutorMsg: TutorMessage = {
        id: `t_${Date.now()}`,
        role: 'tutor',
        content: data.answer,
        citations: Array.isArray(data.citations) ? data.citations : [],
        suggestedFollowUps: data.suggestedFollowUps,
      };
      setMessages((prev) => [...prev, tutorMsg]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Tutor request failed. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div
      data-testid="pdf-tutor-sidebar"
      className="flex flex-col rounded-xl border border-slate-200 bg-white lg:max-h-[calc(100vh-6.5rem)]"
    >
      {/* Sidebar Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>AI Tutor Sidebar</span>
          </div>
          <h3 className="mt-0.5 font-display text-sm font-semibold text-slate-900 truncate">
            Ask About This PDF
          </h3>
          <p className="mt-0.5 truncate text-[11px] text-slate-500">
            Context: {course.sourceFilename}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              aria-label="Clear tutor conversation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close AI tutor sidebar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Thread Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[260px] max-h-[460px] lg:max-h-none">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-slate-600">
              Ask any question about <span className="font-medium text-slate-900">{lesson.title}</span> or the uploaded PDF. Explanations cite source pages directly.
            </p>
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-500">
                Quick questions
              </div>
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendQuestion(prompt)}
                  className="block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-left text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-900 transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg p-3 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'ml-auto max-w-[88%] bg-blue-700 text-white'
                  : 'border border-slate-200 bg-slate-50/80 text-slate-800'
              }`}
            >
              <div className="mb-1 text-[10px] font-semibold opacity-75">
                {msg.role === 'user' ? 'You' : 'PDF Tutor'}
              </div>
              <div className="whitespace-pre-wrap">{msg.content}</div>
              {msg.role === 'tutor' &&
                msg.citations &&
                msg.citations.length > 0 && (
                  <div className="mt-2 font-mono text-[10px] text-slate-500">
                    Sources: {msg.citations.join(' · ')}
                  </div>
                )}
              {msg.role === 'tutor' &&
                msg.suggestedFollowUps &&
                msg.suggestedFollowUps.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-200 pt-2.5">
                    {msg.suggestedFollowUps.map((followUp) => (
                      <button
                        key={followUp}
                        type="button"
                        onClick={() => void sendQuestion(followUp)}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-left text-[11px] font-medium text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                      >
                        {followUp}
                      </button>
                    ))}
                  </div>
                )}
            </div>
          ))
        )}

        {loading && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            Checking the PDF and preparing a concise answer...
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Error & Input Footer */}
      <div className="border-t border-slate-100 p-3.5 space-y-2.5">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800"
          >
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <label htmlFor="tutor-question-input" className="sr-only">
            Ask a question about the uploaded PDF
          </label>
          <input
            id="tutor-question-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about the PDF..."
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            aria-label="Send question to AI Tutor"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
};
