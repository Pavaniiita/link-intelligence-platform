import { useState } from 'react';
import { X, Link2, Tag, Calendar, Loader2 } from 'lucide-react';
import { useCreateLink } from '../hooks/useLinks.js';

export default function CreateLinkModal({ onClose }) {
  const [form, setForm] = useState({
    originalUrl: '',
    customAlias: '',
    campaignSource: '',
    campaignMedium: '',
    campaignName: '',
    expiresAt: '',
  });
  const [showCampaign, setShowCampaign] = useState(false);
  const createLink = useCreateLink();

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      originalUrl: form.originalUrl,
      ...(form.customAlias && { customAlias: form.customAlias }),
      ...(form.campaignSource && { campaignSource: form.campaignSource }),
      ...(form.campaignMedium && { campaignMedium: form.campaignMedium }),
      ...(form.campaignName && { campaignName: form.campaignName }),
      ...(form.expiresAt && { expiresAt: new Date(form.expiresAt).toISOString() }),
    };
    await createLink.mutateAsync(payload);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <div className="flex items-center gap-2" style={{ gap: 10 }}>
            <div style={{ width: 32, height: 32, background: 'var(--gradient-brand)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Link2 size={16} color="white" />
            </div>
            <h2 className="modal-title">Create Short Link</h2>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose}><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {/* Destination URL */}
            <div className="form-group">
              <label className="form-label">Destination URL *</label>
              <input
                type="url"
                id="create-url"
                placeholder="https://example.com/your-long-url"
                value={form.originalUrl}
                onChange={set('originalUrl')}
                required
                autoFocus
              />
              <span className="form-hint">The URL users will be redirected to</span>
            </div>

            {/* Custom Alias */}
            <div className="form-group">
              <label className="form-label">Custom Alias <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
              <div style={{ position: 'relative' }}>
                <span style={{
                  position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
                  color: 'var(--text-muted)', fontSize: '0.85rem', pointerEvents: 'none',
                }}>
                  localhost:3000/
                </span>
                <input
                  type="text"
                  id="create-alias"
                  placeholder="my-campaign"
                  value={form.customAlias}
                  onChange={set('customAlias')}
                  style={{ paddingLeft: 130 }}
                  pattern="[a-zA-Z0-9_-]{2,50}"
                />
              </div>
              <span className="form-hint">Leave blank to auto-generate a Base62 code</span>
            </div>

            {/* Expiry */}
            <div className="form-group">
              <label className="form-label">
                <Calendar size={13} style={{ display: 'inline', marginRight: 4 }} />
                Expiry Date <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                type="datetime-local"
                id="create-expiry"
                value={form.expiresAt}
                onChange={set('expiresAt')}
              />
              <span className="form-hint">Link will return 410 Gone after this date</span>
            </div>

            {/* Campaign UTM toggle */}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowCampaign(!showCampaign)}
              style={{ width: 'fit-content' }}
            >
              <Tag size={13} />
              {showCampaign ? 'Hide' : 'Add'} Campaign UTM Tags
            </button>

            {showCampaign && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '16px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                  UTM Parameters — auto-appended to destination URL
                </div>
                <div className="grid-2">
                  <div className="form-group">
                    <label className="form-label">utm_source</label>
                    <input id="create-utm-source" type="text" placeholder="newsletter, google, twitter" value={form.campaignSource} onChange={set('campaignSource')} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">utm_medium</label>
                    <input id="create-utm-medium" type="text" placeholder="email, cpc, social" value={form.campaignMedium} onChange={set('campaignMedium')} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">utm_campaign</label>
                  <input id="create-utm-campaign" type="text" placeholder="summer-sale-2026" value={form.campaignName} onChange={set('campaignName')} />
                </div>
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button
              type="submit"
              id="create-link-submit"
              className="btn btn-primary"
              disabled={createLink.isPending || !form.originalUrl}
            >
              {createLink.isPending ? <Loader2 size={15} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Link2 size={15} />}
              {createLink.isPending ? 'Creating…' : 'Create Link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
