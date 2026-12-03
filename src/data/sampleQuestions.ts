import templateQuestionsJson from '../../data/questions.template.json';
import type { ExamData } from '../types';

export const examData: ExamData = {
  examTitle: templateQuestionsJson.examTitle,
  questions: templateQuestionsJson.questions as ExamData['questions'],
};

export const IS_USING_SAMPLE_QUESTIONS = true;
