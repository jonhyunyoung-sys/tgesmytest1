import curriculumJson from '../../data/curriculum.json';
import projectConfigJson from '../../data/project-config.json';
import type { AchievementLevelRule, CurriculumData } from '../types';

export const curriculum: CurriculumData = curriculumJson as CurriculumData;

export const achievementLevels: AchievementLevelRule[] =
  projectConfigJson.achievementLevels as AchievementLevelRule[];

export const defaultTargetMaxChars: number =
  projectConfigJson.recordGeneration.targetMaxChars ?? 350;

export function getStandardDescription(code: string): string {
  for (const unit of curriculum.units) {
    const found = unit.standards.find((s) => s.code === code);
    if (found) return found.description;
  }
  return code;
}

export function getUnitTitle(unitNumber: number): string {
  const unit = curriculum.units.find((u) => u.unitNumber === unitNumber);
  return unit ? `${unit.unitNumber}단원. ${unit.title}` : `${unitNumber}단원`;
}
