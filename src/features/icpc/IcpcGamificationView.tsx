import { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle2, Lock, TrendingUp, Trophy } from 'lucide-react';
import { getBadgeById } from '../../config/badges';
import { ICPC_RANK_TITLES, computeRankFromRating } from '../../lib/icpcEngine';
import { loadAcademyLeaderboard } from '../../lib/icpcService';
import { IcpcAcademyProgress, IcpcTag } from '../../types/icpcAcademy';

interface IcpcGamificationViewProps {
  progress: IcpcAcademyProgress;
  isEn: boolean;
}

const RADAR_TAGS: Array<{ tag: IcpcTag; labelAr: string; labelEn: string }> = [
  { tag: 'io', labelAr: 'I/O', labelEn: 'I/O' },
  { tag: 'binary-search', labelAr: 'بحث ثنائي', labelEn: 'BinSearch' },
  { tag: 'greedy', labelAr: 'جشع', labelEn: 'Greedy' },
  { tag: 'graphs', labelAr: 'جراف', labelEn: 'Graphs' },
  { tag: 'dp', labelAr: 'DP', labelEn: 'DP' },
  { tag: 'number-theory', labelAr: 'أعداد', labelEn: 'NumTheory' },
  { tag: 'strings', labelAr: 'نصوص', labelEn: 'Strings' },
  { tag: 'seg-tree', labelAr: 'شجرة مقطع', labelEn: 'SegTree' },
];

const ACADEMY_BADGE_IDS = [
  'icpc_first_ac',
  'icpc_streak_30',
  'icpc_100_solved',
  'icpc_first_try_streak',
  'icpc_first_balloon',
  'icpc_5h_finisher',
];

export function IcpcGamificationView({ progress, isEn }: IcpcGamificationViewProps) {
  const [leaderboard, setLeaderboard] = useState<
    Array<{
      uid: string;
      displayName: string;
      universityName: string;
      rating: number;
      trainingXp: number;
      solvedCount: number;
      streakDays: number;
      pathwayStage: string;
    }>
  >([]);
  const [uniFilter, setUniFilter] = useState('');

  useEffect(() => {
    void loadAcademyLeaderboard().then(setLeaderboard);
  }, []);

  const currentRank = computeRankFromRating(progress.rating);

  // Compute SVG Radar coordinates (center 130, 130; radius 90)
  const radarData = useMemo(() => {
    const cx = 130;
    const cy = 130;
    const maxR = 88;
    return RADAR_TAGS.map((item, idx) => {
      const stat = progress.tagStats[item.tag];
      const pct = stat && stat.attempts > 0
        ? Math.min(1, (stat.solved / stat.attempts) * 0.7 + Math.min(1, stat.solved / 4) * 0.3)
        : 0.12;
      const angle = (Math.PI * 2 * idx) / RADAR_TAGS.length - Math.PI / 2;
      const r = Math.max(14, maxR * pct);
      return {
        ...item,
        pct: Math.round(pct * 100),
        x: cx + r * Math.cos(angle),
        y: cy + r * Math.sin(angle),
        lx: cx + (maxR + 18) * Math.cos(angle),
        ly: cy + (maxR + 18) * Math.sin(angle),
        ax: cx + maxR * Math.cos(angle),
        ay: cy + maxR * Math.sin(angle),
      };
    });
  }, [progress.tagStats]);

  const radarPoints = radarData.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ');

  // Compute SVG Rating Line Graph points
  const ratingGraph = useMemo(() => {
    const history = progress.ratingHistory.length > 0
      ? progress.ratingHistory
      : [{ date: 'Start', rating: progress.rating, delta: 0, label: 'Start' }];
    const minVal = Math.min(800, ...history.map((h) => h.rating)) - 50;
    const maxVal = Math.max(1400, ...history.map((h) => h.rating)) + 50;
    const w = 360;
    const h = 150;
    const padX = 24;
    const padY = 18;
    const pts = history.map((pt, i) => {
      const x = history.length === 1
        ? w / 2
        : padX + (i / (history.length - 1)) * (w - padX * 2);
      const norm = (pt.rating - minVal) / Math.max(1, maxVal - minVal);
      const y = h - padY - norm * (h - padY * 2);
      return { x, y, ...pt };
    });
    return { w, h, minVal, maxVal, pts, polyline: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') };
  }, [progress.ratingHistory, progress.rating]);

  const filteredLeaderboard = useMemo(() => {
    const q = uniFilter.trim().toLowerCase();
    if (!q) return leaderboard;
    return leaderboard.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        (r.universityName || '').toLowerCase().includes(q),
    );
  }, [leaderboard, uniFilter]);

  return (
    <div className="space-y-6">
      {/* Charts Row: SVG Tag Mastery Radar + SVG Rating History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)]">
            {isEn ? 'Topic Mastery Radar' : 'رادار إتقان المواضيع الخوارزمية'}
          </h2>
          <div className="flex items-center justify-center">
            <svg viewBox="0 0 260 260" className="w-full max-w-[280px] h-auto" role="img" aria-label="Tag Mastery Radar">
              {[0.33, 0.66, 1].map((scale) => (
                <circle
                  key={scale}
                  cx="130"
                  cy="130"
                  r={88 * scale}
                  fill="none"
                  stroke="currentColor"
                  className="text-[var(--hc-border)]"
                  strokeDasharray="3 3"
                />
              ))}
              {radarData.map((d) => (
                <g key={d.tag}>
                  <line x1="130" y1="130" x2={d.ax} y2={d.ay} stroke="currentColor" className="text-[var(--hc-border)]" />
                  <text
                    x={d.lx}
                    y={d.ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fill-[var(--hc-muted)] text-[9px] font-bold"
                  >
                    {isEn ? d.labelEn : d.labelAr}
                  </text>
                </g>
              ))}
              <polygon
                points={radarPoints}
                fill="rgba(6, 182, 212, 0.25)"
                stroke="#06b6d4"
                strokeWidth="2"
              />
              {radarData.map((d) => (
                <circle key={d.tag} cx={d.x} cy={d.y} r="3.5" fill="#06b6d4" />
              ))}
            </svg>
          </div>
        </section>

        <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--hc-cyan)]" />
              <span>{isEn ? 'Rating Progression (Elo)' : 'منحنى تطور التقييم (Elo)'}</span>
            </h2>
            <span className={`text-xs font-black ${currentRank.colorClass}`}>
              {isEn ? currentRank.titleEn : currentRank.titleAr} ({progress.rating})
            </span>
          </div>

          <svg viewBox={`0 0 ${ratingGraph.w} ${ratingGraph.h}`} className="w-full h-44" role="img" aria-label="Rating History Graph">
            <line x1="20" y1="20" x2="340" y2="20" stroke="currentColor" className="text-[var(--hc-border)]" strokeDasharray="3 3" />
            <line x1="20" y1="75" x2="340" y2="75" stroke="currentColor" className="text-[var(--hc-border)]" strokeDasharray="3 3" />
            <line x1="20" y1="130" x2="340" y2="130" stroke="currentColor" className="text-[var(--hc-border)]" strokeDasharray="3 3" />
            <polyline
              fill="none"
              stroke="#8b5cf6"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={ratingGraph.polyline}
            />
            {ratingGraph.pts.map((p, idx) => (
              <circle key={idx} cx={p.x} cy={p.y} r="4" fill="#06b6d4" />
            ))}
          </svg>

          {/* Rank Ladder */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-2 border-t border-[var(--hc-border)]">
            {ICPC_RANK_TITLES.map((r) => {
              const active = r.id === currentRank.id;
              return (
                <div
                  key={r.id}
                  className={`p-2 rounded-xl border text-center ${
                    active
                      ? 'border-[var(--hc-cyan)] bg-cyan-500/12'
                      : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)]/60'
                  }`}
                >
                  <p className={`text-[10px] font-black ${r.colorClass}`}>{isEn ? r.titleEn : r.titleAr}</p>
                  <p className="text-[9px] font-mono text-[var(--hc-muted)] tabular-nums">{r.minRating}+</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 6 Academy Badges */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)] flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500" />
          <span>{isEn ? 'ICPC Academy Badges' : 'شارات وأوسمة أكاديمية ICPC'}</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ACADEMY_BADGE_IDS.map((bid) => {
            const b = getBadgeById(bid);
            if (!b) return null;
            const earned = progress.icpcBadges.includes(bid);
            return (
              <div
                key={bid}
                className={`rounded-xl p-3.5 border flex items-start justify-between gap-2 ${
                  earned
                    ? 'border-emerald-500/40 bg-emerald-500/8'
                    : 'border-[var(--hc-border)] bg-[var(--hc-surface-2)] opacity-65'
                }`}
              >
                <div className="space-y-1">
                  <p className="text-xs font-black text-[var(--hc-text)]">
                    {isEn ? b.titleEn : b.titleAr}
                  </p>
                  <p className="text-[11px] text-[var(--hc-muted)]">
                    {isEn ? b.descriptionEn : b.descriptionAr}
                  </p>
                </div>
                {earned ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-[var(--hc-muted)] shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* University & Academy Opt-In Leaderboard */}
      <section className="rounded-2xl p-5 bg-[var(--hc-surface)] border border-[var(--hc-border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm sm:text-base font-black text-[var(--hc-text)] flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>{isEn ? 'University & Academy Leaderboard' : 'لوحة صدارة الجامعات والأكاديمية'}</span>
          </h2>
          <input
            type="text"
            value={uniFilter}
            onChange={(e) => setUniFilter(e.target.value)}
            placeholder={isEn ? 'Filter by university or coder...' : 'ابحث باسم الجامعة أو المتدرب...'}
            className="px-3 py-1.5 rounded-xl bg-[var(--hc-surface-2)] border border-[var(--hc-border)] text-xs min-w-[220px]"
          />
        </div>

        {filteredLeaderboard.length === 0 ? (
          <p className="text-xs text-[var(--hc-muted)]">
            {isEn ? 'Solve an Academy problem while signed in to appear on the opt-in university standings.' : 'سجّل دخولك وحل مسألة ليظهر اسمك وجامعتك في الصدارة التنافسية (حسب تفضيلك).'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[var(--hc-border)] text-[var(--hc-muted)]">
                  <th className="py-2 px-2 text-start">#</th>
                  <th className="py-2 px-2 text-start">{isEn ? 'Competitor' : 'المتنافس'}</th>
                  <th className="py-2 px-2 text-start">{isEn ? 'University' : 'الجامعة'}</th>
                  <th className="py-2 px-2 text-center">{isEn ? 'Rating' : 'التقييم'}</th>
                  <th className="py-2 px-2 text-center">{isEn ? 'Solved' : 'حلول'}</th>
                  <th className="py-2 px-2 text-center">{isEn ? 'XP' : 'XP'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredLeaderboard.map((row, idx) => (
                  <tr key={row.uid} className="border-b border-[var(--hc-border)]/50">
                    <td className="py-2 px-2 font-mono font-bold">{idx + 1}</td>
                    <td className="py-2 px-2 font-black text-[var(--hc-text)]">{row.displayName}</td>
                    <td className="py-2 px-2 text-[var(--hc-muted)]">{row.universityName || '—'}</td>
                    <td className="py-2 px-2 text-center font-mono font-black text-[var(--hc-cyan)]">{row.rating}</td>
                    <td className="py-2 px-2 text-center font-bold text-emerald-500">{row.solvedCount}</td>
                    <td className="py-2 px-2 text-center font-mono">{row.trainingXp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
