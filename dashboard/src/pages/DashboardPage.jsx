import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Link2, MousePointer2, TrendingUp, Activity, Plus, ExternalLink, ChevronRight } from 'lucide-react';
import { useDashboardAnalytics } from '../hooks/useAnalytics.js';
import { useLinks } from '../hooks/useLinks.js';
import CreateLinkModal from '../components/CreateLinkModal.jsx';
import ClickChart from '../components/ClickChart.jsx';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

function StatCard({ icon, label, value, color, loading }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon stat-icon-${color}`}>{icon}</div>
      <div className="stat-value">{loading ? '—' : (value?.toLocaleString() ?? '0')}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export default function DashboardPage() {
  const [showCreate, setShowCreate] = useState(false);
  const { data: analytics, isLoading: analyticsLoading } = useDashboardAnalytics();
  const { data: linksData, isLoading: linksLoading } = useLinks({ limit: 5 });

  const copyShortUrl = (url) => {
    navigator.clipboard.writeText(url);
    toast.success('Copied to clipboard!');
  };

  return (
    <div className="page animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Real-time overview of your link performance</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Create Link
        </button>
      </div>

      {/* Stats */}
      <div className="stats-grid">
        <StatCard icon={<Link2 size={22} />}           label="Total Links"  value={analytics?.totalLinks}  color="blue"   loading={analyticsLoading} />
        <StatCard icon={<MousePointer2 size={22} />}   label="Total Clicks" value={analytics?.totalClicks} color="purple" loading={analyticsLoading} />
        <StatCard icon={<TrendingUp size={22} />}      label="Top Link CTR" value={analytics?.topLinks?.[0]?.totalClicks} color="cyan"   loading={analyticsLoading} />
        <StatCard icon={<Activity size={22} />}        label="Active Today" value={analytics?.topLinks?.length} color="green"  loading={analyticsLoading} />
      </div>

      {/* Charts Row */}
      {analytics?.topLinks?.[0] && (
        <div className="chart-container" style={{ marginBottom: 28 }}>
          <div className="chart-title">
            <span>Click Activity — Top Link ({analytics.topLinks[0].shortCode})</span>
          </div>
          <ClickChart linkId={analytics.topLinks[0].linkId} />
        </div>
      )}

      {/* Top Links */}
      <div className="flex items-center justify-between mb-4">
        <div className="section-title"><Activity size={16} /> Top Performing Links</div>
        <Link to="/links" className="btn btn-ghost btn-sm">View all <ChevronRight size={14} /></Link>
      </div>

      <div className="table-wrapper">
        {linksLoading ? (
          <div className="loader"><div className="spinner" /></div>
        ) : linksData?.links?.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🔗</div>
            <div className="empty-title">No links yet</div>
            <div className="empty-text">Create your first short link to start tracking analytics</div>
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Create your first link
            </button>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Short Link</th>
                <th>Destination</th>
                <th>Clicks</th>
                <th>Created</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {linksData?.links?.map((link) => (
                <tr key={link.id}>
                  <td>
                    <span
                      className="short-code"
                      onClick={() => copyShortUrl(link.shortUrl)}
                      title="Click to copy"
                    >
                      {link.shortCode}
                    </span>
                  </td>
                  <td className="truncate" style={{ maxWidth: 280 }}>
                    <a href={link.originalUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-secondary" style={{ gap: 6 }}>
                      <span className="truncate">{link.originalUrl}</span>
                      <ExternalLink size={12} style={{ flexShrink: 0 }} />
                    </a>
                  </td>
                  <td>
                    <span className={`badge ${link.clickCount > 0 ? 'badge-blue' : 'badge-muted'}`}>
                      {link.clickCount.toLocaleString()}
                    </span>
                  </td>
                  <td className="text-muted text-xs">{format(new Date(link.createdAt), 'MMM d, yyyy')}</td>
                  <td>
                    <Link to={`/links/${link.id}`} className="btn btn-ghost btn-sm">
                      Analytics →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showCreate && <CreateLinkModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}
