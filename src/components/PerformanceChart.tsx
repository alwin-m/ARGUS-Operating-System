interface PerformanceChartProps {
  title: string;
  unit: string;
  samples: number[];
  strokeColor?: string;
  maxValue?: number;
}

export function PerformanceChart({
  title,
  unit,
  samples,
  strokeColor = 'var(--argus-accent)',
  maxValue = 100,
}: PerformanceChartProps) {
  const width = 320;
  const height = 100;
  const pad = 8;
  const data = samples.length > 0 ? samples : [0];
  const latest = data[data.length - 1];
  const peak = Math.max(...data);
  const clampedMax = Math.max(maxValue, 1);

  const points = data.map((val, idx) => {
    const x = data.length === 1 ? width - pad : pad + (idx / (data.length - 1)) * (width - pad * 2);
    const ratio = Math.min(Math.max(val / clampedMax, 0), 1);
    const y = height - pad - ratio * (height - pad * 2);
    return { x, y };
  });

  const linePoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const firstX = points[0].x.toFixed(1);
  const lastX = points[points.length - 1].x.toFixed(1);
  const areaPoints = `${firstX},${height - pad} ${linePoints} ${lastX},${height - pad}`;

  return (
    <div className="argus-card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <strong style={{ fontSize: 12.5 }}>{title}</strong>
        <span style={{ fontSize: 12, color: 'var(--argus-text-muted)' }}>
          Now: <strong>{latest.toFixed(1)}{unit}</strong> · Peak: {peak.toFixed(1)}{unit}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 100, background: 'var(--argus-bg-input)', borderRadius: 6 }}
        role="img"
        aria-label={`${title} time series chart`}
      >
        {[0.25, 0.5, 0.75].map((pct) => {
          const y = (height - pad - pct * (height - pad * 2)).toFixed(1);
          return (
            <line
              key={pct}
              x1={pad}
              y1={y}
              x2={width - pad}
              y2={y}
              stroke="rgba(148, 163, 184, 0.16)"
              strokeDasharray="3 3"
            />
          );
        })}
        <polygon points={areaPoints} fill={strokeColor} fillOpacity="0.18" />
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />
      </svg>
    </div>
  );
}
