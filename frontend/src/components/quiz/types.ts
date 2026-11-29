export type LightDisplay = 'before_answer' | 'after_answer'

export interface QuizOption {
  id: string
  label: string
}

export interface QuizQuestion {
  id: string
  prompt: string
  /** Short context shown above the prompt, e.g. the light pattern being asked about. */
  hint?: string
  answerImageUrl?: string | null
  /** IALA light code, e.g. "Pv(6)+KV" or "V(2) P", shown as an animated light. */
  lightCode?: string
  /** The light is shown, either before the question or after the answer, depending on the question */
  lightDisplay?: LightDisplay
  options: QuizOption[]
}

export interface QuizDefinition {
  id: string
  /** Small uppercase label above the title, matching the other pages' hero style. */
  eyebrow: string
  /** Hero light colours, echoing the dot motif on the IALA lights page. */
  accentLights: string[]
  title: string
  description: string
  questions: QuizQuestion[]
}

export interface QuizAnswer {
  questionId: string
  selectedOptionId: string
  correct: boolean
  correctOptionId: string
  explanation?: string
}
