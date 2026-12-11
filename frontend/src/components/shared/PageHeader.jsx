import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export function PermissionGuard({ permission, anyOf = null, fallback = null, children }) {
  const { hasPermission, hasAnyPermission } = useAuth();
  const allowed = anyOf ? hasAnyPermission(anyOf) : hasPermission(permission);
  if (!allowed) return fallback;
  return children;
}

export function Breadcrumbs({ items = [] }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] text-ink-muted">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={idx} className="inline-flex items-center gap-1.5">
            {idx > 0 && <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />}
            {item.to && !isLast ? (
              <Link to={item.to} className="hover:text-ink-primary transition-colors">
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? 'text-ink-primary font-bold' : ''}>{item.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function PageHeader({ title, subtitle = '', breadcrumbs = [], actions = null }) {
  return (
    <div className="mb-6 pb-5 border-b border-divider">
      {breadcrumbs.length > 0 && (
        <div className="mb-2">
          <Breadcrumbs items={breadcrumbs} />
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] sm:text-[34px] font-normal tracking-[-1.1px] text-ink-primary leading-[1.15]">
            {title}
          </h1>
          {subtitle && <p className="text-[14px] text-ink-secondary mt-1.5">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}
