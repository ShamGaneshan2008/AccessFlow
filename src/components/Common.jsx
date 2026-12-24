import { AlertCircle, ArrowLeft, DoorOpen, Inbox } from 'lucide-react';
import { Link } from 'react-router-dom';
import { statusLabels } from '../services/visits';
import { ThemeToggle } from './ThemeToggle';

export function Brand({ to = '/' }) {
  return <Link className="brand" to={to} aria-label="AccessFlow">
    <img className="brand-mark" src="/accessflow.svg" alt="" width="35" height="35" />
    <span>Access<span className="brand-accent">Flow</span></span>
  </Link>;
}

export function StatusBadge({ status }) {
  return <span className={`status-badge status-${status}`}><span aria-hidden="true" />{statusLabels[status] ?? 'Unknown'}</span>;
}

export function Feedback({ kind = 'error', children }) {
  return <div className={`feedback feedback-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    {kind === 'error' && <AlertCircle size={18} aria-hidden="true" />}
    <div>{children}</div>
  </div>;
}

export function Loading({ children = 'Loading…' }) {
  return <div className="loading" role="status"><span className="skeleton-lines" aria-hidden="true"><i /><i /><i /></span>{children}</div>;
}

export function EmptyState({ title, text, action }) {
  return <div className="empty-state">
    <div className="empty-icon"><Inbox aria-hidden="true" size={25} /></div>
    <h3>{title}</h3><p>{text}</p>{action}
  </div>;
}

export function PageHeader({ eyebrow, title, description, action, back }) {
  return <header className="page-header">
    <div>
      {back && <Link className="back-link" to={back}><ArrowLeft size={16} aria-hidden="true" /> Back to overview</Link>}
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1>{title}</h1><p className="page-description">{description}</p>
    </div>{action}
  </header>;
}

export function PublicHeader({ children }) {
  return <header className="public-header">
    <div className="public-header-inner"><Brand /><div className="public-header-actions">
      {children && <nav aria-label="Main">{children}</nav>}
      <ThemeToggle />
    </div></div>
  </header>;
}

export function PublicFooter() {
  return <footer className="public-footer"><span><DoorOpen size={16} aria-hidden /> Smart visitor management</span><span>AccessFlow</span></footer>;
}
