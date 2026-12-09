import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { sendLiveHeartbeat } from '../lib/sheetsApi';
import type { GameSummaryThemeId, LeaderboardEntry } from '../types';

interface LiveRankTickerProps {
  googleScriptUrl: string;
  accessCode: string;
  className: string;
  studentNumber: string;
  studentName: string;
  themeId: GameSummaryThemeId;
  rp: number;
  maxCombo: number;
  bossesDefeated?: number;
  rankGrade?: 'S' | 'A' | 'B' | 'C';
  progressCurrent: number;
  progressTotal: number;
  onOpenLeaderboard: () => void;
}

export function LiveRankTicker({
  googleScriptUrl,
  accessCode,
  className,
  studentNumber,
  studentName,
  themeId,
  rp,
  maxCombo,
  bossesDefeated = 0,
  rankGrade = 'C',
  progressCurrent,
  progressTotal,
  onOpenLeaderboard,
}: LiveRankTickerProps) {
  const [liveCount, setLiveCount] = useState(0);
  const [myRank, setMyRank] = useState<number | null>(null);
  const unsupportedRef = useRef(false);

  const latestRef = useRef({
    googleScriptUrl,
    accessCode,
    className,
    studentNumber,
    studentName,
    themeId,
    rp,
    maxCombo,
    bossesDefeated,
    rankGrade,
    progressCurrent,
    progressTotal,
  });

  useEffect(() => {
    latestRef.current = {
      googleScriptUrl,
      accessCode,
      className,
      studentNumber,
      studentName,
      themeId,
      rp,
      maxCombo,
      bossesDefeated,
      rankGrade,
      progressCurrent,
      progressTotal,
    };
  }, [
    googleScriptUrl,
    accessCode,
    className,
    studentNumber,
    studentName,
    themeId,
    rp,
    maxCombo,
    bossesDefeated,
    rankGrade,
    progressCurrent,
    progressTotal,
  ]);

  const computeRankFromEntries = (entries: LeaderboardEntry[], cls: string, num: string) => {
    const trimmedCls = cls.trim();
    const trimmedNum = num.trim();
    const pool = trimmedCls
      ? entries.filter((e) => e.className.trim() === trimmedCls)
      : entries;
    const idx = pool.findIndex(
      (e) => e.className.trim() === trimmedCls && e.studentNumber.trim() === trimmedNum
    );
    return idx >= 0 ? idx + 1 : null;
  };

  const pushHeartbeat = async () => {
    const cur = latestRef.current;
    if (!cur.studentName.trim()) return;
    const res = await sendLiveHeartbeat(
      unsupportedRef.current ? '' : cur.googleScriptUrl,
      cur.accessCode,
      {
        className: cur.className,
        studentNumber: cur.studentNumber,
        studentName: cur.studentName,
        themeId: cur.themeId,
        rp: cur.rp,
        maxCombo: cur.maxCombo,
        bossesDefeated: cur.bossesDefeated,
        rankGrade: cur.rankGrade,
        progressCurrent: cur.progressCurrent,
        progressTotal: cur.progressTotal,
        liveStatus:
          cur.progressTotal > 0 && cur.progressCurrent >= cur.progressTotal
            ? 'finished'
            : 'playing',
      }
    );
    if (res.unsupported) {
      unsupportedRef.current = true;
    }
    setLiveCount(res.liveCount);
    setMyRank(computeRankFromEntries(res.entries, cur.className, cur.studentNumber));
  };

  // Periodic heartbeat every 8s
  useEffect(() => {
    void pushHeartbeat();
    const id = window.setInterval(() => {
      void pushHeartbeat();
    }, 8000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleScriptUrl, accessCode, className, studentNumber, themeId]);

  // Debounced heartbeat on progress/RP updates
  useEffect(() => {
    const t = window.setTimeout(() => {
      void pushHeartbeat();
    }, 1800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressCurrent, rp]);

  return (
    <button
      type="button"
      onClick={onOpenLeaderboard}
      title="실시간 리더보드 열기"
      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300/50 bg-amber-400/15 px-2.5 py-1.5 text-xs font-black text-amber-200 transition hover:bg-amber-400/25"
    >
      {liveCount > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-200">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          <span className="hidden sm:inline">LIVE {liveCount}명</span>
          <span className="sm:hidden">{liveCount}</span>
        </span>
      )}
      <Trophy className="h-3.5 w-3.5 text-amber-300" />
      <span>{myRank ? `${myRank}위` : '순위'}</span>
    </button>
  );
}
