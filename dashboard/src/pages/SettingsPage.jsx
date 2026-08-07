import { useState } from 'react';
import { Key, Trash2, Plus, Copy, Eye, EyeOff } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authApi } from '../services/api.js';
import { useAuth } from '../hooks/useAuth.jsx';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

export default function SettingsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKey, setNewKey] = useState(null);
  const [showKeys, setShowKeys] = useState({});

  const { data: meData, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: () => authApi.me().then((r) => r.data),
  });

  const generateKey = useMutation({
    mutationFn: (label) => authApi.generateApiKey(label).then((r) => r.data),
    onSuccess: (data) => {
      setNewKey(data.key);
      setNewKeyLabel('');
      qc.invalidateQueries({ queryKey: ['me'] });
      toast.success('New API key generated!');
    },
    onError: () => toast.error('Failed to generate key'),
  });

  const revokeKey = useMutation({
    mutationFn: (id) => authApi.revokeApiKey(id).then((r) => r.data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['me'] }); toast.success('API key revoked'); },
    onError: () => toast.error('Failed to revoke key'),
  });

  return (
    <div className="page animate-in" style={{ maxWidth: 720 }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Manage your account and API access</p>
        </div>
      </div>

      {/* Account info */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="section-title">Account</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input type="text" value={user?.email || ''} readOnly style={{ cursor: 'default', opacity: 0.7 }} />
          </div>
        </div>
      </div>

      {/* New key reveal */}
      {newKey && (
        <div className="card" style={{ marginBottom: 24, borderColor: 'rgba(16,185,129,0.4)', background: 'rgba(16,185,129,0.05)' }}>
          <div className="flex items-center gap-2 mb-4" style={{ gap: 8, marginBottom: 16 }}>
            <span style={{ fontSize: '1.1rem' }}>🎉</span>
            <span className="font-bold">New API Key — save it now, it won't be shown again</span>
          </div>
          <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 8, padding: '12px 16px', fontFamily: 'JetBrains Mono, monospace', fontSize: '0.85rem', wordBreak: 'break-all', color: 'var(--accent-success)' }}>
            {newKey}
          </div>
          <div className="flex items-center gap-2 mt-2" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => { navigator.clipboard.writeText(newKey); toast.success('Copied!'); }}>
              <Copy size={13} /> Copy
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setNewKey(null)}>Dismiss</button>
          </div>
        </div>
      )}

      {/* API Keys */}
      <div className="card">
        <div className="flex items-center justify-between mb-4" style={{ marginBottom: 20 }}>
          <div className="section-title" style={{ marginBottom: 0 }}><Key size={16} /> API Keys</div>
        </div>

        {/* Generate new key */}
        <div className="flex items-center gap-2 mb-4" style={{ gap: 10, marginBottom: 20 }}>
          <input
            type="text"
            placeholder="Key label (e.g. 'Production App')"
            value={newKeyLabel}
            onChange={(e) => setNewKeyLabel(e.target.value)}
            style={{ maxWidth: 300 }}
          />
          <button
            className="btn btn-primary btn-sm"
            onClick={() => generateKey.mutate(newKeyLabel || 'Unnamed Key')}
            disabled={generateKey.isPending}
            style={{ flexShrink: 0 }}
          >
            <Plus size={14} /> Generate
          </button>
        </div>

        <div className="divider" style={{ marginBottom: 16 }} />

        {/* Keys list */}
        {isLoading ? (
          <div className="loader"><div className="spinner" /></div>
        ) : meData?.apiKeys?.filter(k => k.is_active).length === 0 ? (
          <div className="empty-state" style={{ padding: 32 }}>
            <div className="empty-title">No active API keys</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {meData?.apiKeys?.filter(k => k.is_active).map((key) => (
              <div key={key.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border)' }}>
                <div>
                  <div className="text-sm font-bold" style={{ marginBottom: 4 }}>{key.key_label}</div>
                  <div className="text-xs text-muted">Created {format(new Date(key.created_at), 'MMM d, yyyy')}</div>
                </div>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={() => { if (confirm('Revoke this API key?')) revokeKey.mutate(key.id); }}
                  disabled={revokeKey.isPending}
                >
                  <Trash2 size={13} /> Revoke
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="card" style={{ marginTop: 20, background: 'rgba(99,102,241,0.05)', border: '1px solid rgba(99,102,241,0.2)' }}>
          <div className="text-sm text-secondary">
            <strong style={{ color: 'var(--text-primary)' }}>Using API Keys:</strong>{' '}
            Include <code style={{ background: 'rgba(255,255,255,0.08)', padding: '2px 6px', borderRadius: 4, fontFamily: 'JetBrains Mono, monospace', fontSize: '0.8rem' }}>X-API-Key: lk_...</code> in your request headers instead of a JWT Bearer token.
          </div>
        </div>
      </div>
    </div>
  );
}
