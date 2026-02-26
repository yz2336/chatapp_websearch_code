import { useRef, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import html2canvas from 'html2canvas';

function MetricTimeChartInner({ metricField, points }) {
  const chartRef = useRef(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const handleDownload = async () => {
    if (!chartRef.current) return;
    try {
      const canvas = await html2canvas(chartRef.current, {
        backgroundColor: '#020617',
        useCORS: true,
      });
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${metricField}-vs-time.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Chart download failed', err);
    }
  };

  const prettyMetric = metricField.replace(/_/g, ' ');

  const ChartBody = (
    <div
      className="metric-chart-container"
      ref={chartRef}
      onClick={() => setLightboxOpen(true)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && setLightboxOpen(true)}
    >
      <p className="metric-chart-label">
        {prettyMetric} vs time (click to enlarge)
      </p>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart
          data={points}
          margin={{ top: 12, right: 16, left: 0, bottom: 32 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(148,163,184,0.3)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: 'rgba(148,163,184,0.9)', fontSize: 10 }}
            tickLine={false}
            axisLine={{ stroke: 'rgba(148,163,184,0.6)' }}
          />
          <YAxis
            tick={{ fill: 'rgba(148,163,184,0.9)', fontSize: 10 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: '#020617',
              borderRadius: 8,
              border: '1px solid rgba(148,163,184,0.6)',
              fontSize: 11,
            }}
            labelStyle={{ color: '#e5e7eb', marginBottom: 4 }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#38bdf8"
            strokeWidth={2}
            dot={{ r: 2 }}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );

  return (
    <>
      {ChartBody}
      {lightboxOpen && (
        <div className="lightbox-backdrop" onClick={() => setLightboxOpen(false)}>
          <div
            className="lightbox-content"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="lightbox-toolbar">
              <span className="lightbox-title">
                {prettyMetric} vs time
              </span>
              <button type="button" onClick={handleDownload}>
                Download PNG
              </button>
            </div>
            <div className="lightbox-chart-wrap">
              <ResponsiveContainer width="100%" height={360}>
                <LineChart
                  data={points}
                  margin={{ top: 12, right: 16, left: 0, bottom: 40 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.3)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: 'rgba(148,163,184,0.9)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: 'rgba(148,163,184,0.6)' }}
                  />
                  <YAxis
                    tick={{ fill: 'rgba(148,163,184,0.9)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: '#020617',
                      borderRadius: 8,
                      border: '1px solid rgba(148,163,184,0.6)',
                      fontSize: 11,
                    }}
                    labelStyle={{ color: '#e5e7eb', marginBottom: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="value"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={{ r: 2 }}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function MetricTimeChart({ metricField, points }) {
  if (!points?.length) return null;
  return (
    <div className="engagement-chart-wrap">
      <MetricTimeChartInner metricField={metricField} points={points} />
    </div>
  );
}

