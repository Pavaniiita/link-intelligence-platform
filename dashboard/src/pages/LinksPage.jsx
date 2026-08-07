import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ExternalLink, Trash2, BarChart2, Copy } from 'lucide-react';
import { useLinks, useDeleteLink } from '../hooks/useLinks.js';
import CreateLinkModal from '../components/CreateLinkModal.jsx';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

export default function LinksPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useLinks({ page, limit: 20 });
  const deleteLink = useDeleteLink();

  const copyUrl = (url) => { navigator.clipboard.writeText(url); toast.success('Copied!'); };

  const handleDelete = (id) => {
    if (!confirm('Delete this link? Existing short URLs will return 410 Gone.')) return;
    deleteLink.mutate(id);
  };

  return (
    <div className="page animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Links</h1>
          <p className="page-subtitle">{data?.pagination?.total ?? 0} links total</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={16} /> Create Link
        </button>
      </div>

      <div className="table-wrapper">
        {isLoading ? (
          <div className="loader"><div className="spinner" /></div>
        ) : data?.links?.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🔗</div>
            <div className="empty-title">No links yet</div>
            <div className="empty-text">Create your first shortened link</div>
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              <Plus size={16} /> Create Link
            </button>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Short Code</th>
                <th>Destination URL</th>
                <th>Campaign</th>
                <th>Expires</th>
                <th>Clicks</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data?.links?.map((link) => (
                <tr key={link.id}>
                  <td>
                    <div className="flex items-center gap-2" style={{ gap: 8 }}>
                      <span className="short-code" onClick={() => copyUrl(link.shortUrl)} title="Click to copy">
                        {link.shortCode}
                      </span>
                      {link.customAlias && (
                        <span className="badge badge-blue" style={{ fontSize: '0.65rem' }}>alias</span>
                      )}
                    </div>
                  </td>
                  <td style={{ maxWidth: 260 }}>
                    <div className="flex items-center gap-2 truncate" style={{ gap: 6 }}>
                      <span className="truncate text-sm text-secondary">{link.originalUrl}</span>
                      <a href={link.originalUrl} target="_blank" rel="noreferrer" style={{ flexShrink: 0, color: 'var(--text-muted)' }}>
                        <ExternalLink size={12} />
                      </a>
                    </div>
                  </td>
                  <td>
                    {link.campaign?.source ? (
                      <span className="badge badge-muted" style={{ fontSize: '0.65rem' }}>
                        {link.campaign.source}
                        {link.campaign.medium ? ` / ${link.campaign.medium}` : ''}
                      </span>
                    ) : <span className="text-muted text-xs">—</span>}
                  </td>
                  <td className="text-xs text-muted">
                    {link.expiresAt
                      ? <span className="badge badge-yellow">{format(new Date(link.expiresAt), 'MMM d, yy')}</span>
                      : <span>Never</span>
                    }
                  </td>
                  <td>
                    <span className={`badge ${link.clickCount > 0 ? 'badge-green' : 'badge-muted'}`}>
                      {link.clickCount.toLocaleString()}
                    </span>
                  </td>
                  <td className="text-xs text-muted">{format(new Date(link.createdAt), 'MMM d, yyyy')}</td>
                  <td>
                    <div className="flex items-center" style={{ gap: 6 }}>
                      <button className="btn btn-ghost btn-icon btn-sm" onClick={() => copyUrl(link.shortUrl)} title="Copy short URL">
                        <Copy size={14} />
                      </button>
                      <Link to={`/links/${link.id}`} className="btn btn-ghost btn-icon btn-sm" title="View analytics">
                        <BarChart2 size={14} />
                      </Link>
                      <button className="btn btn-danger btn-icon btn-sm" onClick={() => handleDelete(link.id)} title="Delete link">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Pagination */}
        {data?.pagination && data.pagination.pages > 1 && (
          <div className="pagination">
            <button className="btn btn-secondary btn-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>
              ← Prev
            </button>
            <span className="text-sm text-muted">
              Page {page} of {data.pagination.pages}
            </span>
            <button className="btn btn-secondary btn-sm" onClick={() => setPage((p) => Math.min(data.pagination.pages, p + 1))} disabled={page === data.pagination.pages}>
              Next →
            </button>
          </div>
        )}
      </div>

      {showCreate && <CreateLinkModal onClose={() => setShowCreate(false)} />}
    </div>
  );
}
