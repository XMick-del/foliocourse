export type CourseDepth = 'quick' | 'standard' | 'deep';

export type LabKind =
  | 'parameter_sandbox'
  | 'process_flow'
  | 'comparison_matrix'
  | 'case_lab';

export interface SandboxParameter {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit: string;
}

export interface SandboxOutput {
  id: string;
  label: string;
  formula: string;
  unit: string;
  normalRange: [number, number];
  description?: string;
}

export interface SandboxCurveConfig {
  xLabel: string;
  yLabel: string;
  xVar: string;
  xMin: number;
  xMax: number;
  yFormula: string;
  yMin?: number;
  yMax?: number;
}

export interface ParameterSandboxLab {
  kind: 'parameter_sandbox';
  title: string;
  summary: string;
  parameters: SandboxParameter[];
  outputs: SandboxOutput[];
  curveConfig?: SandboxCurveConfig;
}

export interface ProcessFlowStep {
  id: string;
  label: string;
  role: string;
  inputSignal: string;
  outputSignal: string;
  detail: string;
  faultImpact: string;
}

export interface ProcessFlowLab {
  kind: 'process_flow';
  title: string;
  summary: string;
  steps: ProcessFlowStep[];
}

export interface ComparisonCriterion {
  id: string;
  label: string;
  defaultWeight: number;
}

export interface ComparisonOption {
  id: string;
  name: string;
  summary: string;
  scores: Record<string, number>;
}

export interface ComparisonMatrixLab {
  kind: 'comparison_matrix';
  title: string;
  summary: string;
  criteria: ComparisonCriterion[];
  options: ComparisonOption[];
}

export interface CaseStage {
  id: string;
  prompt: string;
  clue: string;
  predictionQuestion: string;
  choices: string[];
  correctIndex: number;
  resolution: string;
}

export interface CaseLab {
  kind: 'case_lab';
  title: string;
  summary: string;
  stages: CaseStage[];
}

export type InteractiveLab =
  | ParameterSandboxLab
  | ProcessFlowLab
  | ComparisonMatrixLab
  | CaseLab;

export interface WalkthroughStep {
  id: string;
  title: string;
  explanation: string;
  keyTakeaway: string;
  sourcePage?: string;
  formulaOrSnippet?: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
  sourcePage?: string;
}

export type QuizQuestionType = 'multiple_choice' | 'true_false';

export interface QuizQuestion {
  id: string;
  questionType?: QuizQuestionType;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourcePage?: string;
  relatedStepId?: string;
}

export interface Lesson {
  id: string;
  title: string;
  durationMinutes: number;
  summary: string;
  steps: WalkthroughStep[];
  lab: InteractiveLab;
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
}

export interface CourseModule {
  id: string;
  number: number;
  title: string;
  objective: string;
  lessons: Lesson[];
}

export interface Course {
  id: string;
  title: string;
  subtitle: string;
  subject: string;
  sourceFilename: string;
  sourcePages: number;
  depth: CourseDepth;
  createdAt: string;
  coverImage?: string;
  isSample?: boolean;
  overview: string;
  documentDigest?: string;
  learningOutcomes: string[];
  modules: CourseModule[];
}

export type FlashcardRating = 'review' | 'good' | 'mastered';

export interface CourseProgress {
  completedLessonIds: string[];
  flashcardRatings: Record<string, FlashcardRating>;
  quizAnswers: Record<string, number>;
  labExploredLessonIds: string[];
  generatedModuleQuizzes?: Record<string, QuizQuestion[]>;
  lastOpenedLessonId?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'tutor';
  content: string;
  citations?: string[];
  suggestedFollowUps?: string[];
}
