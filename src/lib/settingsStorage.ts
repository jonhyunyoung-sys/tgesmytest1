import projectConfigJson from '../../data/project-config.json';
import {
  CHATBOT_INSTRUCTIONS_RAW,
  CHATBOT_KNOWLEDGE_SUMMARY_RAW,
} from '../data/chatbotKnowledge';
import type { TeacherSettings } from '../types';

const SETTINGS_STORAGE_KEY = 'science_5_2_teacher_settings_v2';

export function getDefaultSettings(): TeacherSettings {
  const configuredUrl =
    (import.meta.env.VITE_GOOGLE_SCRIPT_URL as string) ||
    projectConfigJson.googleSheets?.webAppUrl ||
    '';

  return {
    googleScriptUrl: configuredUrl,
    teacherPin: '5200',
    examAccessCode: '5201',
    openaiApiKey: '',
    openaiModel: 'gpt-4o-mini',
    chatbotInstructions: CHATBOT_INSTRUCTIONS_RAW,
    chatbotKnowledge: CHATBOT_KNOWLEDGE_SUMMARY_RAW,
    targetSentences: 3,
    targetMaxBytes: 900,
    batchSize: 4,
  };
}

export function loadTeacherSettings(): TeacherSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TeacherSettings>;
    return {
      ...defaults,
      ...parsed,
      googleScriptUrl: parsed.googleScriptUrl || defaults.googleScriptUrl,
      examAccessCode: parsed.examAccessCode || defaults.examAccessCode,
      chatbotInstructions: parsed.chatbotInstructions || defaults.chatbotInstructions,
      chatbotKnowledge: parsed.chatbotKnowledge || defaults.chatbotKnowledge,
    };
  } catch {
    return defaults;
  }
}

export function saveTeacherSettings(settings: TeacherSettings): void {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}
