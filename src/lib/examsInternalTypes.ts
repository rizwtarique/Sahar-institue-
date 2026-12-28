export type ExamQuestionTypeLike = 'single_choice' | 'multiple_choice';

export interface ExamOption {
  id: string;
  label: string;
  text: string;
}
