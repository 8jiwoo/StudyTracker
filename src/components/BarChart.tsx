import { useState } from 'react';
import { formatDuration } from '../lib/time.ts';

export type Bar = { key: string; label: string; value: number; tip: string; muted?: boolean };

/**
 * Single-series bar chart (HTML, so it scales without distorting rounded ends).
 * Hover / focus a column for a tooltip; an optional dashed reference line marks a goal.
 */
export function BarChart({
  data,
  height = 180,
  reference,
  referenceLabel,
  labelEvery = 1,
  activeKey,
  title,
}: {
  data: Bar[];
  height?: number;
  reference?: number;
  referenceLabel?: string;
  labelEvery?: number;
  activeKey?: string;
  title: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, reference ?? 0, ...data.map((d) => d.value)) * 1.08;
  const h = hover != null ? data[hover] : null;
  return (
    <figure className="chart" aria-label={title}>
      <div className="chart-plot" style={{ height }} onMouseLeave={() => setHover(null)}>
        <span className="chart-max">{formatDuration(max / 1.08)}</span>
        {reference != null && reference > 0 && (
          <div className="chart-ref" style={{ bottom: `${(reference / max) * 100}%` }}>
            <span>{referenceLabel}</span>
          </div>
        )}
        {data.map((d, i) => (
          <button
            key={d.key}
            className={'chart-col' + (hover === i ? ' hover' : '')}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={d.tip}
          >
            <span
              className={'chart-bar' + (d.key === activeKey ? ' active' : '') + (d.muted ? ' muted' : '')}
              style={{ height: d.value > 0 ? `max(3px, ${(d.value / max) * 100}%)` : 0 }}
            />
          </button>
        ))}
        {h && hover != null && (
          <div className="chart-tip glass" style={{ left: `${((hover + 0.5) / data.length) * 100}%` }} role="tooltip">
            <strong>{formatDuration(h.value)}</strong>
            <span>{h.tip.split(' · ')[0]}</span>
          </div>
        )}
      </div>
      <div className="chart-axis" aria-hidden="true">
        {data.map((d, i) => (
          <span key={d.key} className={d.key === activeKey ? 'active' : ''}>
            {i % labelEvery === 0 ? d.label : ''}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        {title}:{' '}
        {data
          .filter((d) => d.value > 0)
          .map((d) => d.tip)
          .join('; ') || 'no study time'}
      </figcaption>
    </figure>
  );
}
