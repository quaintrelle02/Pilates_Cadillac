import type { PairedParticipantScore } from '../../core/scoring/categories';
import type { DescriptiveStats } from '../../core/stats/descriptive';

interface PairedSlopePlotProps {
  pairs: PairedParticipantScore[];
  preStats: DescriptiveStats;
  postStats: DescriptiveStats;
  exerciseName: string;
}

/**
 * Plot titik berpasangan (PRE -> POST) dengan garis penghubung per peserta
 * serta penanda median & IQR (Q1-Q3).
 */
export function PairedSlopePlot({
  pairs,
  preStats,
  postStats,
  exerciseName,
}: PairedSlopePlotProps) {
  const width = 460;
  const height = 270;
  const padLeft = 52;
  const padRight = 32;
  const padTop = 24;
  const padBottom = 38;
  const plotHeight = height - padTop - padBottom;

  const xPre = padLeft + 88;
  const xPost = width - padRight - 88;
  const yScale = (score: number) => padTop + plotHeight - (score / 6) * plotHeight;

  const jitterOffsets = new Map<string, number>();
  const preBuckets = new Map<number, number>();
  const postBuckets = new Map<number, number>();

  pairs.forEach((p) => {
    const preCount = preBuckets.get(p.preScore) ?? 0;
    preBuckets.set(p.preScore, preCount + 1);
    const postCount = postBuckets.get(p.postScore) ?? 0;
    postBuckets.set(p.postScore, postCount + 1);
    jitterOffsets.set(`${p.participantId}_pre`, ((preCount % 5) - 2) * 4);
    jitterOffsets.set(`${p.participantId}_post`, ((postCount % 5) - 2) * 4);
  });

  const renderBox = (stats: DescriptiveStats, cx: number, fill: string, stroke: string) => {
    if (stats.q1 === null || stats.q3 === null || stats.median === null) return null;
    const yQ3 = yScale(stats.q3);
    const yQ1 = yScale(stats.q1);
    const yMed = yScale(stats.median);
    const boxH = Math.max(4, yQ1 - yQ3);
    return (
      <g>
        <rect
          x={cx - 18}
          y={yQ3}
          width={36}
          height={boxH}
          rx={6}
          fill={fill}
          fillOpacity={0.35}
          stroke={stroke}
          strokeWidth={1.5}
        />
        <line x1={cx - 18} y1={yMed} x2={cx + 18} y2={yMed} stroke={stroke} strokeWidth={2.5} />
      </g>
    );
  };

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto h-64 w-full max-w-lg"
        role="img"
        aria-label={`Paired plot PRE ke POST untuk ${exerciseName}`}
      >
        {/* Horizontal gridlines 0..6 */}
        {[0, 1, 2, 3, 4, 5, 6].map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.12}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[11px] dark:fill-slate-400"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Axis labels */}
        <text
          x={14}
          y={height / 2}
          textAnchor="middle"
          transform={`rotate(-90 14 ${height / 2})`}
          className="fill-slate-500 text-[11px] font-medium dark:fill-slate-400"
        >
          S_total (0–6)
        </text>
        <text
          x={xPre}
          y={height - 10}
          textAnchor="middle"
          className="fill-blush-700 text-xs font-semibold dark:fill-blush-300"
        >
          PRE (Sebelum)
        </text>
        <text
          x={xPost}
          y={height - 10}
          textAnchor="middle"
          className="fill-sage-700 text-xs font-semibold dark:fill-sage-300"
        >
          POST (Sesudah)
        </text>

        {/* IQR boxes */}
        {renderBox(preStats, xPre - 34, '#F6CAD8', '#C55C80')}
        {renderBox(postStats, xPost + 34, '#B0D8C0', '#497F62')}

        {/* Paired lines & dots */}
        {pairs.map((p) => {
          const jPre = jitterOffsets.get(`${p.participantId}_pre`) ?? 0;
          const jPost = jitterOffsets.get(`${p.participantId}_post`) ?? 0;
          const y1 = yScale(p.preScore) + jPre * 0.45;
          const y2 = yScale(p.postScore) + jPost * 0.45;
          const stroke =
            p.deltaS > 0 ? '#5F9C7A' : p.deltaS < 0 ? '#DF7D9E' : '#94A3B8';
          return (
            <g key={p.participantId}>
              <title>
                {p.participantCode}: PRE={p.preScore}, POST={p.postScore}, ΔS={p.deltaS}
              </title>
              <line
                x1={xPre}
                y1={y1}
                x2={xPost}
                y2={y2}
                stroke={stroke}
                strokeWidth={2}
                strokeOpacity={0.75}
              />
              <circle cx={xPre} cy={y1} r={4.5} fill="#EEA5BD" stroke="#FFFFFF" strokeWidth={1.5} />
              <circle cx={xPost} cy={y2} r={4.5} fill="#5F9C7A" stroke="#FFFFFF" strokeWidth={1.5} />
            </g>
          );
        })}
      </svg>

      <div className="mt-2 flex flex-wrap justify-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sage-500" /> Membaik (ΔS &gt; 0)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Tetap (ΔS = 0)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blush-500" /> Memburuk (ΔS &lt; 0)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded border border-sage-600 bg-sage-200/60" /> Kotak IQR &amp; garis median
        </span>
      </div>
    </div>
  );
}
