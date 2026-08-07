import { useLocation } from 'react-router-dom';
import { Bell, ExternalLink } from 'lucide-react';

const titles = {
  '/dashboard': 'Dashboard',
  '/links':     'My Links',
  '/settings':  'Settings',
};

export default function Navbar() {
  const { pathname } = useLocation();
  const title = titles[pathname] || (pathname.startsWith('/links/') ? 'Link Analytics' : 'LinkIntel');

  return (
    <header className="navbar">
      <div className="navbar-title">{title}</div>
      <div className="navbar-actions">
        <a
          href="http://localhost:3000/api/docs"
          target="_blank"
          rel="noreferrer"
          className="btn btn-ghost btn-sm"
          style={{ gap: 6 }}
        >
          <ExternalLink size={14} />
          API Docs
        </a>
      </div>
    </header>
  );
}
