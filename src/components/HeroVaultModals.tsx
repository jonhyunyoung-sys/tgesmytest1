import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Save, Shield, Sparkles, Swords, Unlock, X } from 'lucide-react';
import {
  CLASS_AWAKENINGS,
  CLASS_PROMOTIONS,
  DUNGEON_BOONS,
  DUNGEON_ITEMS,
  getEffectiveClassName,
  getEffectiveHeroImage,
  HERO_CLASSES,
  isArmorItem,
  isWeaponItem,
  type AwakeningId,
  type DungeonBoonId,
  type DungeonItemId,
  type HeroClassId,
  type PromotionId,
} from '../lib/dungeonEngine';
import { HeroEquipmentAvatar } from './HeroEquipmentAvatar';
import {
  buildCharacterKey,
  loadHeroCharacter,
  parseClassToGradeAndRoom,
  saveHeroCharacter,
} from '../lib/sheetsApi';
import type { SavedHeroProfile } from '../types';
import { OrnateFrameOverlay } from './GameUiChrome';

interface LoadHeroModalProps {
  googleScriptUrl: string;
  accessCode: string;
  defaultClassName: string;
  defaultStudentNumber: string;
  onLoaded: (hero: SavedHeroProfile) => void;
  onClose: () => void;
}

export function LoadHeroModal({
  googleScriptUrl,
  accessCode,
  defaultClassName,
  defaultStudentNumber,
  onLoaded,
  onClose,
}: LoadHeroModalProps) {
  const parsed = parseClassToGradeAndRoom(defaultClassName);
  const [grade, setGrade] = useState<number>(parsed.grade);
  const [classNumber, setClassNumber] = useState<number>(parsed.classNumber);
  const [studentNumber, setStudentNumber] = useState<number>(
    Math.max(1, Math.min(35, Number(defaultStudentNumber) || 1))
  );
  const [pin4, setPin4] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [foundHero, setFoundHero] = useState<SavedHeroProfile | null>(null);
  const [foundSource, setFoundSource] = useState<'sheets' | 'local'>('local');

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin4.trim())) {
      setError('비밀번호는 숫자 4자리로 입력해 주세요.');
      return;
    }
    setLoading(true);
    setError('');
    setFoundHero(null);

    const res = await loadHeroCharacter(googleScriptUrl, accessCode, {
      grade,
      classNumber,
      studentNumber,
      pin4: pin4.trim(),
    });
    setLoading(false);

    if (!res.ok || !res.character) {
      setError(res.error || '저장된 캐릭터를 불러오지 못했습니다.');
      return;
    }
    setFoundHero(res.character);
    setFoundSource(res.source ?? 'local');
  };

  const cls = foundHero ? HERO_CLASSES[foundHero.heroClass as HeroClassId] ?? HERO_CLASSES.knight : null;
  const loadedTitle = foundHero
    ? getEffectiveClassName(
        (foundHero.heroClass as HeroClassId) ?? 'knight',
        foundHero.promotionId,
        foundHero.awakeningId
      )
    : '';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-game-pop relative w-full max-w-lg overflow-hidden rounded-3xl border-2 border-amber-300/70 bg-slate-900 p-5 text-white shadow-2xl"
      >
        <OrnateFrameOverlay opacityClass="opacity-30" />

        <div className="relative z-10 flex items-center justify-between border-b border-white/15 pb-3">
          <div className="flex items-center gap-2">
            <Unlock className="h-5 w-5 text-amber-300" />
            <div>
              <h3 className="font-arcade text-lg text-amber-200">저장한 캐릭터 불러오기</h3>
              <p className="text-[11px] text-slate-300">
                학년 · 반 · 출석번호 + 클리어 시 설정한 비밀번호 4자리
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleLookup} className="relative z-10 mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">학년</label>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
                className="w-full rounded-xl border border-white/20 bg-slate-950 px-2.5 py-2 text-xs font-bold text-white"
              >
                {[4, 5, 6].map((g) => (
                  <option key={g} value={g}>
                    {g}학년
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">반</label>
              <select
                value={classNumber}
                onChange={(e) => setClassNumber(Number(e.target.value))}
                className="w-full rounded-xl border border-white/20 bg-slate-950 px-2.5 py-2 text-xs font-bold text-white"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((c) => (
                  <option key={c} value={c}>
                    {c}반
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-300">출석번호</label>
              <select
                value={studentNumber}
                onChange={(e) => setStudentNumber(Number(e.target.value))}
                className="w-full rounded-xl border border-white/20 bg-slate-950 px-2.5 py-2 text-xs font-bold text-white"
              >
                {Array.from({ length: 35 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}번
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-300">
              비밀번호 4자리
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-amber-300" />
              <input
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={4}
                value={pin4}
                onChange={(e) => setPin4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="숫자 4자리 입력"
                className="w-full rounded-xl border border-white/20 bg-slate-950 py-2.5 pr-10 pl-9 font-mono text-base font-black tracking-[0.3em] text-amber-300 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPin((s) => !s)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || pin4.length < 4}
            className="arcade-btn-3d font-arcade flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-indigo-900 bg-gradient-to-r from-indigo-500 to-cyan-500 py-2.5 text-sm text-white hover:brightness-110 disabled:opacity-45"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
            <span>{loading ? '캐릭터 확인 중...' : '캐릭터 조회하기'}</span>
          </button>
        </form>

        {foundHero && cls && (
          <div className="animate-game-pop relative z-10 mt-4 rounded-2xl border-2 border-emerald-400/70 bg-slate-950/90 p-4">
            <div className="flex items-center gap-3">
              <HeroEquipmentAvatar
                heroImage={getEffectiveHeroImage(
                  (foundHero.heroClass as HeroClassId) ?? 'knight',
                  foundHero.promotionId,
                  foundHero.awakeningId
                )}
                alt={cls.name}
                weaponId={foundHero.equippedWeapon}
                armorId={foundHero.equippedArmor}
                size="md"
                showEquipPips
                className="shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                    Lv.{foundHero.level}
                  </span>
                  {(foundHero.awakeningId || foundHero.promotionId) && (
                    <span className="rounded-full bg-fuchsia-500/30 px-2 py-0.5 text-[10px] font-black text-fuchsia-200 ring-1 ring-fuchsia-400/50">
                      {loadedTitle}
                    </span>
                  )}
                  <span className="rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                    클리어 {foundHero.clearCount}회
                  </span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                    {foundSource === 'sheets' ? '클라우드 저장' : '기기 저장'}
                  </span>
                </div>
                <p className="font-arcade mt-1 truncate text-lg text-white">
                  {foundHero.nickname || cls.name}
                </p>
                <p className="font-mono text-[11px] font-bold text-slate-300">
                  HP {foundHero.maxHp} · ATK {foundHero.atk} · DEF {foundHero.def} · 최고{' '}
                  {foundHero.bestScore.toLocaleString()} RP
                </p>
                {(isWeaponItem(foundHero.equippedWeapon) || isArmorItem(foundHero.equippedArmor)) && (
                  <p className="mt-0.5 truncate text-[10px] font-bold text-amber-200">
                    {isWeaponItem(foundHero.equippedWeapon)
                      ? `⚔️ ${DUNGEON_ITEMS[foundHero.equippedWeapon as DungeonItemId].name}`
                      : ''}
                    {isWeaponItem(foundHero.equippedWeapon) && isArmorItem(foundHero.equippedArmor)
                      ? ' · '
                      : ''}
                    {isArmorItem(foundHero.equippedArmor)
                      ? `🛡️ ${DUNGEON_ITEMS[foundHero.equippedArmor as DungeonItemId].name}`
                      : ''}
                  </p>
                )}
              </div>
            </div>

            {foundHero.boons.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1">
                {foundHero.boons.slice(0, 6).map((bId) => {
                  const boon = DUNGEON_BOONS[bId as DungeonBoonId];
                  if (!boon) return null;
                  return (
                    <span
                      key={bId}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200"
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      {boon.name}
                    </span>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => onLoaded(foundHero)}
              className="arcade-btn-3d font-arcade mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-b-4 border-emerald-800 bg-gradient-to-r from-emerald-400 to-teal-500 py-2.5 text-sm text-slate-950 hover:brightness-110"
            >
              <Swords className="h-4 w-4" />
              <span>이 캐릭터로 입장하기!</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface SaveHeroCardProps {
  googleScriptUrl: string;
  accessCode: string;
  className: string;
  studentNumber: string;
  studentName: string;
  heroClass: HeroClassId;
  level: number;
  maxHp: number;
  atk: number;
  def: number;
  gold: number;
  floor: number;
  score: number;
  rankGrade: 'S' | 'A' | 'B' | 'C';
  boons: string[];
  prevClearCount: number;
  initialNickname?: string;
  promotionId?: string;
  awakeningId?: string;
  equippedWeapon?: string;
  equippedArmor?: string;
}

export function SaveHeroCard({
  googleScriptUrl,
  accessCode,
  className,
  studentNumber,
  studentName,
  heroClass,
  level,
  maxHp,
  atk,
  def,
  gold,
  floor,
  score,
  rankGrade,
  boons,
  prevClearCount,
  initialNickname,
  promotionId,
  awakeningId,
  equippedWeapon,
  equippedArmor,
}: SaveHeroCardProps) {
  const { grade, classNumber } = parseClassToGradeAndRoom(className);
  const stuNum = Math.max(1, Number(studentNumber) || 1);
  const charKey = buildCharacterKey(grade, classNumber, stuNum);
  const cls = HERO_CLASSES[heroClass];
  const validPromo = promotionId && promotionId in CLASS_PROMOTIONS ? (promotionId as PromotionId) : undefined;
  const validAwak = awakeningId && awakeningId in CLASS_AWAKENINGS ? (awakeningId as AwakeningId) : undefined;
  const effectiveTitle = getEffectiveClassName(heroClass, validPromo, validAwak);

  const [nickname, setNickname] = useState(() => initialNickname || effectiveTitle || cls.name);
  const [pin4, setPin4] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin4.trim())) {
      setStatusMsg({ ok: false, text: '비밀번호 4자리 숫자를 입력해 주세요.' });
      return;
    }
    setSaving(true);
    setStatusMsg(null);

    const profile: SavedHeroProfile = {
      characterKey: charKey,
      grade,
      classNumber,
      studentNumber: stuNum,
      displayName: studentName,
      nickname: nickname.trim() || cls.name,
      heroClass,
      level,
      maxHp,
      atk,
      def,
      gold,
      maxFloor: floor,
      clearCount: prevClearCount + 1,
      bestScore: score,
      rankGrade,
      boons,
      promotionId: validPromo,
      awakeningId: validAwak,
      equippedWeapon: isWeaponItem(equippedWeapon) ? equippedWeapon : undefined,
      equippedArmor: isArmorItem(equippedArmor) ? equippedArmor : undefined,
      savedAt: new Date().toLocaleString('ko-KR'),
    };

    const res = await saveHeroCharacter(googleScriptUrl, accessCode, pin4.trim(), profile);
    setSaving(false);

    if (!res.ok) {
      setStatusMsg({ ok: false, text: res.error || '저장에 실패했습니다.' });
      return;
    }

    setStatusMsg({
      ok: true,
      text:
        res.source === 'sheets'
          ? `클라우드 저장 완료! (${grade}학년 ${classNumber}반 ${stuNum}번 · 비밀번호로 다른 기기에서도 불러올 수 있어요!)`
          : `이 기기에 저장 완료! (클라우드 연동은 Apps Script v3.1 배포 시 활성화됩니다.)`,
    });
  };

  return (
    <form
      onSubmit={handleSave}
      className="rounded-2xl border-2 border-amber-300/70 bg-gradient-to-br from-amber-50 via-orange-50/70 to-yellow-50 p-3.5 text-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Save className="h-4 w-4 text-amber-700" />
          <span className="text-xs font-black text-amber-950">
            클리어 캐릭터 저장하기 (다음 도전에 이어서 사용!)
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2.5 py-0.5 font-mono text-[10px] font-black text-amber-950">
          <Shield className="h-3 w-3" />
          {grade}학년 {classNumber}반 {stuNum}번 · {prevClearCount + 1}회 클리어
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
        <input
          type="text"
          maxLength={12}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          placeholder="캐릭터 별명 (예: 불꽃과학자)"
          className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none sm:col-span-5"
        />

        <div className="relative sm:col-span-4">
          <input
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            maxLength={4}
            value={pin4}
            onChange={(e) => setPin4(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="비밀번호 4자리"
            className="w-full rounded-xl border border-amber-300 bg-white py-2 pr-8 pl-3 font-mono text-xs font-black tracking-widest text-slate-900 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPin((s) => !s)}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
          >
            {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        <button
          type="submit"
          disabled={saving || pin4.length < 4}
          className="arcade-btn-3d inline-flex items-center justify-center gap-1.5 rounded-xl border-b-4 border-amber-800 bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2 text-xs font-black text-white hover:brightness-110 disabled:opacity-45 sm:col-span-3"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          <span>{saving ? '저장 중' : '캐릭터 저장'}</span>
        </button>
      </div>

      <p className="mt-1.5 text-[10px] font-semibold text-amber-900/80">
        저장 능력치: Lv.{level} · HP {maxHp} · ATK {atk} · DEF {def} · 축복 {boons.length}개
        {isWeaponItem(equippedWeapon)
          ? ` · 무기 [${DUNGEON_ITEMS[equippedWeapon as DungeonItemId].name}]`
          : ''}
        {isArmorItem(equippedArmor)
          ? ` · 방어구 [${DUNGEON_ITEMS[equippedArmor as DungeonItemId].name}]`
          : ''}{' '}
        — 다음에 <strong>학년+반+출석번호+비밀번호 4자리</strong>로 불러올 수 있어요!
      </p>

      {statusMsg && (
        <div
          className={`mt-2 flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold ${
            statusMsg.ok ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'
          }`}
        >
          {statusMsg.ok && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
          <span>{statusMsg.text}</span>
        </div>
      )}
    </form>
  );
}
