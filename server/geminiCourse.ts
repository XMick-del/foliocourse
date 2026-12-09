import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  Course,
  CourseDepth,
  InteractiveLab,
  LabKind,
  QuizQuestion,
  QuizQuestionType,
  TutorMessage,
} from '../src/types/course.ts';
import { isValidFormula } from '../src/utils/formulaEngine.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to generate courses from uploaded PDFs.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function unwrapUpstreamErrorMessage(err: unknown): {
  code?: number;
  statusText?: string;
  message: string;
} {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err ?? '');
  const numericStatus =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  const trimmed = rawMessage.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; message?: string; status?: string };
        code?: number;
        message?: string;
        status?: string;
      };
      const inner = parsed.error ?? parsed;
      if (inner && typeof inner.message === 'string') {
        return {
          code: typeof inner.code === 'number' ? inner.code : numericStatus,
          statusText: typeof inner.status === 'string' ? inner.status : undefined,
          message: inner.message,
        };
      }
    } catch {
      // Fall through to raw string handling
    }
  }

  return {
    code: Number.isFinite(numericStatus) ? numericStatus : undefined,
    message: rawMessage || 'Unexpected error communicating with the AI service.',
  };
}

export function isTransientGeminiError(err: unknown): boolean {
  const { code, statusText, message } = unwrapUpstreamErrorMessage(err);
  const upper = `${statusText ?? ''} ${message}`.toUpperCase();
  return (
    code === 503 ||
    code === 502 ||
    code === 504 ||
    code === 500 ||
    code === 429 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED')
  );
}

export function formatGeminiError(err: unknown): {
  status: number;
  message: string;
} {
  const { code, statusText, message } = unwrapUpstreamErrorMessage(err);
  const upper = `${statusText ?? ''} ${message}`.toUpperCase();

  if (message.includes('GEMINI_API_KEY')) {
    return { status: 503, message };
  }

  if (
    code === 503 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return {
      status: 503,
      message:
        'The AI model is temporarily experiencing high demand. Please wait a few seconds and try again.',
    };
  }

  if (code === 429 || upper.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'AI request rate limit reached temporarily. Please wait a moment and try again, or check your quota in Settings > Secrets.',
    };
  }

  if (
    code === 403 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      message:
        'Gemini API key permission error. Please verify your API key in Settings > Secrets.',
    };
  }

  if (code === 400 || upper.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: message || 'The PDF payload could not be processed. Try another PDF or shorter depth.',
    };
  }

  return {
    status: code && code >= 400 && code < 600 ? code : 500,
    message: message || 'Failed to complete the AI request. Please try again.',
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateWithRetry<T>(
  runPrimary: () => Promise<T>,
  runFallback?: () => Promise<T>,
  delaysMs: number[] = [1200, 2600]
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= delaysMs.length; attempt++) {
    try {
      return await runPrimary();
    } catch (err) {
      lastError = err;
      if (!isTransientGeminiError(err) || attempt === delaysMs.length) {
        break;
      }
      const jitter = Math.floor(Math.random() * 300);
      await sleep(delaysMs[attempt] + jitter);
    }
  }

  if (runFallback && isTransientGeminiError(lastError)) {
    try {
      return await runFallback();
    } catch (fallbackErr) {
      lastError = fallbackErr;
    }
  }

  throw lastError;
}

const COURSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    subject: { type: Type.STRING },
    sourcePages: { type: Type.INTEGER },
    overview: { type: Type.STRING },
    documentDigest: {
      type: Type.STRING,
      description:
        'Comprehensive 600-1000 word structured reference digest of the entire PDF with explicit Page citations, formulas, definitions, and claims for downstream Q&A and quiz generation.',
    },
    learningOutcomes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    modules: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          number: { type: Type.INTEGER },
          title: { type: Type.STRING },
          objective: { type: Type.STRING },
          lessons: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                durationMinutes: { type: Type.INTEGER },
                summary: { type: Type.STRING },
                steps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                      keyTakeaway: { type: Type.STRING },
                      sourcePage: { type: Type.STRING },
                      formulaOrSnippet: { type: Type.STRING },
                    },
                    required: ['title', 'explanation', 'keyTakeaway'],
                  },
                },
                lab: {
                  type: Type.OBJECT,
                  properties: {
                    kind: {
                      type: Type.STRING,
                      enum: [
                        'parameter_sandbox',
                        'process_flow',
                        'comparison_matrix',
                        'case_lab',
                      ],
                    },
                    title: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    parameters: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          label: { type: Type.STRING },
                          min: { type: Type.NUMBER },
                          max: { type: Type.NUMBER },
                          step: { type: Type.NUMBER },
                          defaultValue: { type: Type.NUMBER },
                          unit: { type: Type.STRING },
                        },
                        required: [
                          'id',
                          'label',
                          'min',
                          'max',
                          'step',
                          'defaultValue',
                          'unit',
                        ],
                      },
                    },
                    outputs: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          label: { type: Type.STRING },
                          formula: { type: Type.STRING },
                          unit: { type: Type.STRING },
                          normalMin: { type: Type.NUMBER },
                          normalMax: { type: Type.NUMBER },
                          description: { type: Type.STRING },
                        },
                        required: [
                          'id',
                          'label',
                          'formula',
                          'unit',
                          'normalMin',
                          'normalMax',
                        ],
                      },
                    },
                    curveConfig: {
                      type: Type.OBJECT,
                      properties: {
                        xLabel: { type: Type.STRING },
                        yLabel: { type: Type.STRING },
                        xVar: { type: Type.STRING },
                        xMin: { type: Type.NUMBER },
                        xMax: { type: Type.NUMBER },
                        yFormula: { type: Type.STRING },
                      },
                      required: [
                        'xLabel',
                        'yLabel',
                        'xVar',
                        'xMin',
                        'xMax',
                        'yFormula',
                      ],
                    },
                    flowSteps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          label: { type: Type.STRING },
                          role: { type: Type.STRING },
                          inputSignal: { type: Type.STRING },
                          outputSignal: { type: Type.STRING },
                          detail: { type: Type.STRING },
                          faultImpact: { type: Type.STRING },
                        },
                        required: [
                          'id',
                          'label',
                          'role',
                          'inputSignal',
                          'outputSignal',
                          'detail',
                          'faultImpact',
                        ],
                      },
                    },
                    criteria: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          label: { type: Type.STRING },
                          defaultWeight: { type: Type.NUMBER },
                        },
                        required: ['id', 'label', 'defaultWeight'],
                      },
                    },
                    options: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          name: { type: Type.STRING },
                          summary: { type: Type.STRING },
                          scoresList: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                criterionId: { type: Type.STRING },
                                score: { type: Type.NUMBER },
                              },
                              required: ['criterionId', 'score'],
                            },
                          },
                        },
                        required: ['id', 'name', 'summary', 'scoresList'],
                      },
                    },
                    stages: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          prompt: { type: Type.STRING },
                          clue: { type: Type.STRING },
                          predictionQuestion: { type: Type.STRING },
                          choices: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                          },
                          correctIndex: { type: Type.INTEGER },
                          resolution: { type: Type.STRING },
                        },
                        required: [
                          'id',
                          'prompt',
                          'clue',
                          'predictionQuestion',
                          'choices',
                          'correctIndex',
                          'resolution',
                        ],
                      },
                    },
                  },
                  required: ['kind', 'title', 'summary'],
                },
                flashcards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      front: { type: Type.STRING },
                      back: { type: Type.STRING },
                      hint: { type: Type.STRING },
                      sourcePage: { type: Type.STRING },
                    },
                    required: ['front', 'back'],
                  },
                },
                quiz: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionType: {
                        type: Type.STRING,
                        enum: ['multiple_choice', 'true_false'],
                      },
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                      sourcePage: { type: Type.STRING },
                    },
                    required: [
                      'questionType',
                      'question',
                      'options',
                      'correctIndex',
                      'explanation',
                    ],
                  },
                },
              },
              required: [
                'title',
                'durationMinutes',
                'summary',
                'steps',
                'lab',
                'flashcards',
                'quiz',
              ],
            },
          },
        },
        required: ['number', 'title', 'objective', 'lessons'],
      },
    },
  },
  required: [
    'title',
    'subtitle',
    'subject',
    'sourcePages',
    'overview',
    'documentDigest',
    'learningOutcomes',
    'modules',
  ],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeLab(rawLab: any, fallbackTitle: string): InteractiveLab {
  const kind: LabKind = rawLab?.kind ?? 'process_flow';
  const title = rawLab?.title || `${fallbackTitle} Lab`;
  const summary =
    rawLab?.summary || 'Interactive concept explorer derived from the source PDF.';

  if (
    kind === 'parameter_sandbox' &&
    Array.isArray(rawLab?.parameters) &&
    rawLab.parameters.length > 0 &&
    Array.isArray(rawLab?.outputs) &&
    rawLab.outputs.length > 0
  ) {
    const parameters = rawLab.parameters.slice(0, 4).map((p: Record<string, unknown>, idx: number) => {
      const safeId = String(p.id || `p${idx + 1}`).replace(/[^a-zA-Z0-9_]/g, '_');
      const min = Number(p.min ?? 0);
      const max = Number(p.max ?? 100);
      const safeMax = max > min ? max : min + 10;
      const defaultVal = Number(p.defaultValue ?? (min + safeMax) / 2);
      return {
        id: safeId,
        label: String(p.label || `Parameter ${idx + 1}`),
        min,
        max: safeMax,
        step: Number(p.step) > 0 ? Number(p.step) : (safeMax - min) / 20,
        defaultValue: Math.min(safeMax, Math.max(min, defaultVal)),
        unit: String(p.unit || ''),
      };
    });

    const sampleVars: Record<string, number> = {};
    for (const p of parameters) {
      sampleVars[p.id] = p.defaultValue;
    }

    const outputs = rawLab.outputs.slice(0, 3).map((o: Record<string, unknown>, idx: number) => {
      const rawFormula = String(o.formula || parameters[0].id);
      const valid = isValidFormula(rawFormula, sampleVars);
      const normalMin = Number(o.normalMin ?? 0);
      const normalMax = Number(o.normalMax ?? 100);
      return {
        id: String(o.id || `out_${idx + 1}`),
        label: String(o.label || `Metric ${idx + 1}`),
        formula: valid ? rawFormula : parameters[0].id,
        unit: String(o.unit || ''),
        normalRange: [
          Math.min(normalMin, normalMax),
          Math.max(normalMin, normalMax),
        ] as [number, number],
        description: o.description ? String(o.description) : undefined,
      };
    });

    let curveConfig = undefined;
    if (rawLab.curveConfig) {
      const xVar = String(rawLab.curveConfig.xVar || 'x').replace(/[^a-zA-Z0-9_]/g, '_');
      const xMin = Number(rawLab.curveConfig.xMin ?? 0);
      const xMax = Number(rawLab.curveConfig.xMax ?? 100);
      const yFormula = String(rawLab.curveConfig.yFormula || xVar);
      if (
        xMax > xMin &&
        isValidFormula(yFormula, { ...sampleVars, [xVar]: (xMin + xMax) / 2 })
      ) {
        curveConfig = {
          xLabel: String(rawLab.curveConfig.xLabel || xVar),
          yLabel: String(rawLab.curveConfig.yLabel || outputs[0].label),
          xVar,
          xMin,
          xMax,
          yFormula,
        };
      }
    }

    return {
      kind: 'parameter_sandbox',
      title,
      summary,
      parameters,
      outputs,
      curveConfig,
    };
  }

  if (
    kind === 'comparison_matrix' &&
    Array.isArray(rawLab?.criteria) &&
    rawLab.criteria.length > 0 &&
    Array.isArray(rawLab?.options) &&
    rawLab.options.length > 0
  ) {
    const criteria = rawLab.criteria.slice(0, 5).map((c: Record<string, unknown>, idx: number) => ({
      id: String(c.id || `c${idx + 1}`),
      label: String(c.label || `Criterion ${idx + 1}`),
      defaultWeight: Math.min(10, Math.max(1, Number(c.defaultWeight ?? 5))),
    }));
    const options = rawLab.options.slice(0, 4).map((opt: Record<string, unknown>, idx: number) => {
      const scores: Record<string, number> = {};
      const list = Array.isArray(opt.scoresList) ? opt.scoresList : [];
      for (const item of list as Array<Record<string, unknown>>) {
        scores[String(item.criterionId)] = Math.min(10, Math.max(1, Number(item.score ?? 5)));
      }
      for (const c of criteria) {
        if (!(c.id in scores)) scores[c.id] = 6;
      }
      return {
        id: String(opt.id || `opt_${idx + 1}`),
        name: String(opt.name || `Option ${idx + 1}`),
        summary: String(opt.summary || ''),
        scores,
      };
    });
    return {
      kind: 'comparison_matrix',
      title,
      summary,
      criteria,
      options,
    };
  }

  if (kind === 'case_lab' && Array.isArray(rawLab?.stages) && rawLab.stages.length > 0) {
    return {
      kind: 'case_lab',
      title,
      summary,
      stages: rawLab.stages.slice(0, 4).map((s: Record<string, unknown>, idx: number) => {
        const choices = Array.isArray(s.choices) && s.choices.length >= 2
          ? s.choices.map(String)
          : ['Option A', 'Option B'];
        const correctIdx = Math.min(
          choices.length - 1,
          Math.max(0, Number(s.correctIndex ?? 0))
        );
        return {
          id: String(s.id || `stage_${idx + 1}`),
          prompt: String(s.prompt || ''),
          clue: String(s.clue || ''),
          predictionQuestion: String(s.predictionQuestion || 'What happens next?'),
          choices,
          correctIndex: correctIdx,
          resolution: String(s.resolution || ''),
        };
      }),
    };
  }

  const rawSteps = Array.isArray(rawLab?.flowSteps) ? rawLab.flowSteps : [];
  const steps =
    rawSteps.length > 0
      ? rawSteps.slice(0, 6).map((st: Record<string, unknown>, idx: number) => ({
          id: String(st.id || `flow_${idx + 1}`),
          label: String(st.label || `Stage ${idx + 1}`),
          role: String(st.role || 'Core Step'),
          inputSignal: String(st.inputSignal || 'Input state'),
          outputSignal: String(st.outputSignal || 'Processed state'),
          detail: String(st.detail || ''),
          faultImpact: String(
            st.faultImpact || 'Downstream stages stall or degrade if interrupted.'
          ),
        }))
      : [
          {
            id: 'flow_1',
            label: 'Input Intake',
            role: 'Stage 1',
            inputSignal: 'Raw source conditions',
            outputSignal: 'Structured input',
            detail: summary,
            faultImpact: 'Subsequent reasoning lacks foundational context.',
          },
          {
            id: 'flow_2',
            label: 'Core Mechanism',
            role: 'Stage 2',
            inputSignal: 'Structured input',
            outputSignal: 'Transformed outcome',
            detail: 'Applies the central principle described in the PDF.',
            faultImpact: 'System produces inaccurate or incomplete results.',
          },
        ];

  return {
    kind: 'process_flow',
    title,
    summary,
    steps,
  };
}

export async function generateCourseFromPdf(params: {
  filename: string;
  base64Data: string;
  depth: CourseDepth;
  focusGoal?: string;
}): Promise<Course> {
  const ai = getAiClient();

  const depthPlan =
    params.depth === 'quick'
      ? 'Create 2 focused modules with 2 lessons each (4 lessons total). Keep explanations concise and crisp.'
      : params.depth === 'deep'
      ? 'Create 3 to 4 comprehensive modules with 2 to 3 lessons each (8-10 lessons total). Include deeper derivations, edge cases, and nuanced quiz checks.'
      : 'Create 3 balanced modules with 2 lessons each (6 lessons total).';

  const systemInstruction = `You are an expert curriculum architect and interactive learning designer.
Your job is to transform the attached PDF document into a genuinely engaging, useful, interactive course.
Follow these strict rules:
1. Ground every concept, formula, page citation ("Page X"), flashcard, and quiz question strictly in the PDF content.
2. ${depthPlan}
3. Never create walls of text. Break each lesson into 3-4 bite-sized walkthrough steps with a clear explanation and a single crisp keyTakeaway.
4. For EVERY lesson, design a truly interactive lab matched to the concept:
   - Use "parameter_sandbox" whenever the PDF involves quantitative relationships, equations, rates, capacities, physics, biology, finance, or scaling laws. Ensure every parameter id is a simple alphanumeric identifier (e.g. "rate", "temp", "n") and every output formula uses ONLY those parameter ids, numbers, +, -, *, /, ^, parentheses, and safe functions (min, max, abs, sqrt, pow, exp, log, clamp, round). If providing curveConfig, use xVar (like "x") and ensure yFormula evaluates cleanly with xVar and parameter ids.
   - Use "process_flow" for multi-stage mechanisms, architectures, workflows, pipelines, historical sequences, or legal procedures (populate flowSteps).
   - Use "comparison_matrix" for comparing frameworks, algorithms, policies, or designs (populate criteria and options with scoresList).
   - Use "case_lab" for clinical cases, debugging traces, worked problem-solving, or strategic decisions (populate stages).
5. Vary lab types across lessons so the course feels rich and multi-modal.
6. Provide 3-4 high-yield flashcards and 3 multiple-choice quiz questions per lesson with clear explanations.`;

  const userPrompt = params.focusGoal?.trim()
    ? `Transform this PDF ("${params.filename}") into an interactive ${params.depth} course. Learner focus goal: "${params.focusGoal.trim()}".`
    : `Transform this PDF ("${params.filename}") into an interactive ${params.depth} course.`;

  const courseContents = {
    parts: [
      {
        inlineData: {
          mimeType: 'application/pdf',
          data: params.base64Data,
        },
      },
      { text: userPrompt },
    ],
  };

  const response = await generateWithRetry(
    () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: courseContents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: COURSE_SCHEMA,
        },
      }),
    () =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: courseContents,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: COURSE_SCHEMA,
        },
      })
  );

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Model returned an empty response while generating the course.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parsed: any = JSON.parse(rawText);
  const courseId = `course_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const modules = (Array.isArray(parsed.modules) ? parsed.modules : []).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (mod: any, mIdx: number) => ({
      id: `${courseId}_m${mIdx + 1}`,
      number: Number(mod.number ?? mIdx + 1),
      title: String(mod.title || `Module ${mIdx + 1}`),
      objective: String(mod.objective || ''),
      lessons: (Array.isArray(mod.lessons) ? mod.lessons : []).map(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (lesson: any, lIdx: number) => {
          const lessonId = `${courseId}_m${mIdx + 1}_l${lIdx + 1}`;
          const steps = (Array.isArray(lesson.steps) ? lesson.steps : []).map(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (s: any, sIdx: number) => ({
              id: `${lessonId}_s${sIdx + 1}`,
              title: String(s.title || `Concept ${sIdx + 1}`),
              explanation: String(s.explanation || ''),
              keyTakeaway: String(s.keyTakeaway || ''),
              sourcePage: s.sourcePage ? String(s.sourcePage) : undefined,
              formulaOrSnippet: s.formulaOrSnippet
                ? String(s.formulaOrSnippet)
                : undefined,
            })
          );

          return {
            id: lessonId,
            title: String(lesson.title || `Lesson ${lIdx + 1}`),
            durationMinutes: Math.max(3, Number(lesson.durationMinutes ?? 6)),
            summary: String(lesson.summary || ''),
            steps,
            lab: normalizeLab(lesson.lab, String(lesson.title || 'Concept')),
            flashcards: (Array.isArray(lesson.flashcards) ? lesson.flashcards : []).map(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (fc: any, fIdx: number) => ({
                id: `${lessonId}_f${fIdx + 1}`,
                front: String(fc.front || ''),
                back: String(fc.back || ''),
                hint: fc.hint ? String(fc.hint) : undefined,
                sourcePage: fc.sourcePage ? String(fc.sourcePage) : undefined,
              })
            ),
            quiz: (Array.isArray(lesson.quiz) ? lesson.quiz : []).map(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (q: any, qIdx: number) => {
                const options =
                  Array.isArray(q.options) && q.options.length >= 2
                    ? q.options.map(String)
                    : ['True', 'False'];
                const correctIndex = Math.min(
                  options.length - 1,
                  Math.max(0, Number(q.correctIndex ?? 0))
                );
                return {
                  id: `${lessonId}_q${qIdx + 1}`,
                  questionType:
                    q.questionType === 'true_false'
                      ? ('true_false' as const)
                      : ('multiple_choice' as const),
                  question: String(q.question || ''),
                  options,
                  correctIndex,
                  explanation: String(q.explanation || ''),
                  sourcePage: q.sourcePage ? String(q.sourcePage) : undefined,
                  relatedStepId: steps[0]?.id,
                };
              }
            ),
          };
        }
      ),
    })
  );

  return {
    id: courseId,
    title: String(parsed.title || params.filename.replace(/\.pdf$/i, '')),
    subtitle: String(
      parsed.subtitle || 'Interactive course generated from uploaded PDF'
    ),
    subject: String(parsed.subject || 'General'),
    sourceFilename: params.filename,
    sourcePages: Math.max(1, Number(parsed.sourcePages ?? 1)),
    depth: params.depth,
    createdAt: new Date().toISOString().slice(0, 10),
    overview: String(parsed.overview || ''),
    documentDigest: String(parsed.documentDigest || parsed.overview || ''),
    learningOutcomes: Array.isArray(parsed.learningOutcomes)
      ? parsed.learningOutcomes.map(String)
      : [],
    modules,
  };
}

export async function generateModuleQuiz(params: {
  courseTitle: string;
  moduleId: string;
  moduleTitle: string;
  moduleObjective: string;
  moduleContent: string;
  documentDigest: string;
  pdfBase64?: string;
  questionFormat: 'mixed' | 'multiple_choice' | 'true_false';
  count: number;
}): Promise<QuizQuestion[]> {
  const ai = getAiClient();
  const safeCount = Math.min(10, Math.max(2, Math.round(params.count || 5)));

  const formatInstruction =
    params.questionFormat === 'true_false'
      ? 'Generate ONLY true/false questions. Each questionType MUST be "true_false" and options MUST be exactly ["True", "False"]. Write crisp declarative statements that are unambiguously true or false according to the PDF.'
      : params.questionFormat === 'multiple_choice'
      ? 'Generate ONLY 4-option multiple-choice questions. Each questionType MUST be "multiple_choice" with 4 distinct, plausible options and 1 clearly correct answer.'
      : 'Generate a balanced mix of multiple-choice (4 options, questionType "multiple_choice") and true/false (options ["True", "False"], questionType "true_false") questions.';

  const promptText = `Course: ${params.courseTitle}
Target Module: ${params.moduleTitle}
Module Objective: ${params.moduleObjective}

Parsed PDF Digest:
${params.documentDigest}

Module Content:
${params.moduleContent}

Task: Generate exactly ${safeCount} assessment questions for this module grounded directly in the PDF content.
${formatInstruction}
Include clear explanations and page citations (e.g., "Page 4") for every question.`;

  const parts = params.pdfBase64
    ? [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: params.pdfBase64,
          },
        },
        { text: promptText },
      ]
    : [{ text: promptText }];

  const quizSchema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            questionType: {
              type: Type.STRING,
              enum: ['multiple_choice', 'true_false'],
            },
            question: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            correctIndex: { type: Type.INTEGER },
            explanation: { type: Type.STRING },
            sourcePage: { type: Type.STRING },
          },
          required: [
            'questionType',
            'question',
            'options',
            'correctIndex',
            'explanation',
          ],
        },
      },
    },
    required: ['questions'],
  };

  const quizSystemInstruction =
    'You are an expert assessment designer. Every question, option, explanation, and sourcePage citation must come strictly from the provided PDF content and module material.';

  const response = await generateWithRetry(
    () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: quizSystemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: quizSchema,
        },
      }),
    () =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: { parts },
        config: {
          systemInstruction: quizSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: quizSchema,
        },
      })
  );

  const raw = response.text;
  if (!raw) {
    throw new Error('Model returned an empty quiz response.');
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const parsed: any = JSON.parse(raw);
  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
  const batchId = Date.now().toString(36);

  return rawQuestions.slice(0, safeCount).map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (q: any, idx: number): QuizQuestion => {
      const qType: QuizQuestionType =
        params.questionFormat === 'true_false'
          ? 'true_false'
          : params.questionFormat === 'multiple_choice'
          ? 'multiple_choice'
          : q.questionType === 'true_false'
          ? 'true_false'
          : 'multiple_choice';

      const options =
        qType === 'true_false'
          ? ['True', 'False']
          : Array.isArray(q.options) && q.options.length >= 2
          ? q.options.slice(0, 4).map(String)
          : ['Option A', 'Option B', 'Option C', 'Option D'];

      const correctIndex = Math.min(
        options.length - 1,
        Math.max(0, Number(q.correctIndex ?? 0))
      );

      return {
        id: `${params.moduleId}_gen_${batchId}_${idx + 1}`,
        questionType: qType,
        question: String(q.question || ''),
        options,
        correctIndex,
        explanation: String(q.explanation || ''),
        sourcePage: q.sourcePage ? String(q.sourcePage) : undefined,
      };
    }
  );
}

export async function askCourseTutor(params: {
  courseTitle: string;
  sourceFilename: string;
  lessonTitle: string;
  lessonContext: string;
  documentDigest: string;
  pdfBase64?: string;
  history: TutorMessage[];
  question: string;
}): Promise<{
  answer: string;
  citations: string[];
  suggestedFollowUps: string[];
}> {
  const ai = getAiClient();

  const historyText = params.history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Tutor'}: ${m.content}`)
    .join('\n');

  const promptText = `Course: ${params.courseTitle}
Source PDF: ${params.sourceFilename}
Current Lesson: ${params.lessonTitle}

Full PDF Reference Digest:
${params.documentDigest || '(Refer to attached PDF)'}

Current Lesson Material:
${params.lessonContext}

Recent Conversation:
${historyText || '(none)'}

Learner Question:
${params.question}`;

  const parts = params.pdfBase64
    ? [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: params.pdfBase64,
          },
        },
        { text: promptText },
      ]
    : [{ text: promptText }];

  const tutorSchema = {
    type: Type.OBJECT,
    properties: {
      answer: { type: Type.STRING },
      citations: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
      suggestedFollowUps: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
      },
    },
    required: ['answer', 'citations', 'suggestedFollowUps'],
  };

  const tutorSystemInstruction =
    'You are a clear, concise AI course tutor grounded directly in the uploaded PDF document and lesson material. Answer the learner question concisely (under 180 words unless a step-by-step derivation is requested), cite specific pages or sections in "citations" (e.g., ["Page 4", "Section 2"]), and suggest 2 short follow-up questions. If a question goes beyond the PDF, state clearly what the document covers vs. does not cover.';

  const response = await generateWithRetry(
    () =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction: tutorSystemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: tutorSchema,
        },
      }),
    () =>
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: { parts },
        config: {
          systemInstruction: tutorSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: tutorSchema,
        },
      })
  );

  const raw = response.text;
  if (!raw) {
    throw new Error('Tutor returned an empty response.');
  }
  const parsed = JSON.parse(raw);
  return {
    answer: String(parsed.answer || ''),
    citations: Array.isArray(parsed.citations)
      ? parsed.citations.slice(0, 4).map(String)
      : [],
    suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
      ? parsed.suggestedFollowUps.slice(0, 3).map(String)
      : [],
  };
}
