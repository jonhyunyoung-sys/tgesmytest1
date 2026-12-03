import instructionsRaw from '../../data/gpt-chatbot/instructions.md?raw';
import knowledgeSummaryRaw from '../../data/gpt-chatbot/knowledge_science_summary.md?raw';

export const CHATBOT_INSTRUCTIONS_RAW = instructionsRaw.trim();
export const CHATBOT_KNOWLEDGE_SUMMARY_RAW = knowledgeSummaryRaw.trim();
export const CHATBOT_KNOWLEDGE_FILES = [
  '00_학교생활기록부_작성_AI_사용법.txt',
  '2026 생활기록부 기재요령(초등).pdf',
  '(260210업로드)학교생활기록부 기재요령 주요 개정사항_초등.pptx',
  '학교수준 교육과정 가이드.pdf',
  '강원특별자치도교육청 중등교육과_1. 2026학년도 귀국자 편입학 업무처리 지침(2026. 2. 1. 시행).hwpx',
];
