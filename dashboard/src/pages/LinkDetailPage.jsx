import { useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, MousePointer2, Copy, ExternalLink, Wifi } from 'lucide-react';
import { useLink } from '../hooks/useLinks.js';
import { useLinkAnalytics, useTimeSeries, useLiveAnalytics } from '../hooks/useAnalytics.js';
import ClickChart from '../components/ClickChart.jsx';
import ReferrerChart from '../components/ReferrerChart.jsx';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function LinkDetailPage() {
  const { id } = useParams();
  const { data: linkData } = useLink(id);
  const { data: analyticsData, refetch } = useLinkAnalytics(id);
  const [liveAnalytics, setLiveAnalytics] = useState(null);
  const [isLive, setIsLive] = useState(false);
  const [period, setPeriod] = useState('7d');

  const onLiveUpdate = useCallback((data) => {
    setIsLive(true);
    setLiveAnalytics(data);
    refetch();
  }, [refetch]);

  useLiveAnalytics(id, onLiveUpdate);

  const link = linkData?.link;
  const analytics = analyticsData?.analytics;
  const totalClicks = liveAnalytics?.totalClicks ?? analytics?.totalClicks ?? 0;

  const copyUrl = (url) => { navigator.clipboard.writeText(url); toast.success('Copied!'); };

  return (
    <div className="page animate-in">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4" style={{ gap: 12, marginBottom: 24 }}>
        <Link to="/links" className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} /> Back
        </Link>
        {isLive && (
          <div className="live-badge">
            <div className="live-dot" />
            LIVE
          </div>
        )}
      </div>

      {link && (
        <div className="card" style={{ marginBottom: 28, background: 'var(--gradient-surface)' }}>
          <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div className="flex items-center gap-3" style={{ gap: 12, marginBottom: 8 }}>
                <span
                  className="short-code"
                  style={{ fontSize: '1.1rem', padding: '6px 14px' }}
                  onClick={() => copyUrl(link.shortUrl)}
                  title="Click to copy short URL"
                >
                  {link.shortCode}
                </span>
                {link.customAlias && <span className="badge badge-blue">custom alias</span>}
                {link.expiresAt && <span className="badge badge-yellow">expires {format(new Date(link.expiresAt), 'MMM d, yyyy')}</span>}
              </div>
              <a href={link.originalUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-secondary text-sm" style={{ gap: 6 }}>
                <span>{link.originalUrl.slice(0, 80)}{link.originalUrl.length > 80 ? '…' : ''}</span>
                <ExternalLink size={12} />
              </a>
              {link.campaign?.source && (
                <div className="flex items-center gap-2 mt-2" style={{ gap: 8, marginTop: 10 }}>
                  <span className="badge badge-muted">📢 {link.campaign.source}</span>
                  {link.campaign.medium && <span className="badge badge-muted">{link.campaign.medium}</span>}
                  {link.campaign.name && <span className="badge badge-muted">{link.campaign.name}</span>}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="stat-value" style={{ fontSize: '2.5rem', animation: 'countUp 0.3s ease' }}>
                {totalClicks.toLocaleString()}
              </div>
              <div className="stat-label">total clicks</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => copyUrl(link.shortUrl)}>
              <Copy size={13} /> Copy Link
            </button>
            <a href={link.shortUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
              <ExternalLink size={13} /> Test Redirect
            </a>
          </div>
        </div>
      )}

      {/* Period Selector */}
      <div className="flex items-center gap-2 mb-4" style={{ gap: 8, marginBottom: 20 }}>
        {['7d', '30d', 'all'].map((p) => (
          <button
            key={p}
            className={`btn btn-sm ${period === p ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setPeriod(p)}
          >
            {p === 'all' ? 'All time' : `Last ${p}`}
          </button>
        ))}
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 28 }}>
        <div className="chart-container">
          <div className="chart-title">
            <span>Daily Clicks</span>
            {isLive && <div className="live-badge" style={{ fontSize: '0.65rem' }}><div className="live-dot" /> Live</div>}
          </div>
          <ClickChart linkId={id} period={period} liveData={liveAnalytics?.clicksByDay} />
        </div>
        <div className="chart-container">
          <div className="chart-title"><span>Top Referrers</span></div>
          <ReferrerChart
            data={liveAnalytics?.topReferrers ?? analytics?.topReferrers ?? []}
          />
        </div>
      </div>

      {/* Last clicked */}
      {analytics?.lastClickedAt && (
        <div className="card" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 18px' }}>
          <Wifi size={14} color="var(--accent-success)" />
          <span className="text-sm text-secondary">
            Last click: {format(new Date(analytics.lastClickedAt), "MMM d, yyyy 'at' HH:mm")}
          </span>
        </div>
      )}
    </div>
  );
}
