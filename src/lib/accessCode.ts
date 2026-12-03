export const DEFAULT_EXAM_ACCESS_CODE = '5201';

export function normalizeAccessCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * 초등 5학년 학생이 태블릿에서 쉽게 읽고 입력할 수 있는 4자리 숫자 입장 코드 생성
 */
export function generateRandomAccessCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

/**
 * 교사 QR 배포 링크에 함께 실리는 경량 무결성 토큰
 * (Google Apps Script v2 미배포 상태에서도 교사가 방금 만든 QR 링크를 자동 인식하는 용도;
 *  Apps Script v2가 배포되면 서버의 설정 시트 입장 코드가 최우선 권한을 가집니다.)
 */
export function computeQrAccessToken(presetId: string, accessCode: string): string {
  const input = `sci52-qr-v1:${presetId}:${normalizeAccessCode(accessCode)}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36).padStart(7, '0').slice(0, 7);
}

export function verifyQrAccessToken(
  presetId: string,
  accessCode: string,
  token?: string
): boolean {
  if (!token || !accessCode) return false;
  return computeQrAccessToken(presetId, accessCode) === token.trim();
}
