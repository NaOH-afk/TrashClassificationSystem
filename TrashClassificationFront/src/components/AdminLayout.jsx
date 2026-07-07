import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../App';
import {
  AdminHubIcon,
  AdminStatsIcon,
  AdminCategoryIcon,
  AdminMajorIcon,
  AdminSampleIcon,
  AdminModelIcon,
} from './AdminIcons';

export const ADMIN_MODULES = [
  { path: '/admin/stats', label: '数据统计', Icon: AdminStatsIcon },
  { path: '/admin/categories', label: '细分类管理', Icon: AdminCategoryIcon },
  { path: '/admin/major-classes', label: '四大类管理', Icon: AdminMajorIcon },
  { path: '/admin/samples', label: '样本管理', Icon: AdminSampleIcon },
  { path: '/admin/models', label: '模型管理', Icon: AdminModelIcon },
];

const NAV_ITEMS = [
  { path: '/admin', label: '工作台', Icon: AdminHubIcon, exact: true },
  ...ADMIN_MODULES,
];

function AdminLayout({ children, title, subtitle, headerAction }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isActive = (path, exact) => {
    if (exact) return location.pathname === path;
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  const breadcrumbLabel = title || '工作台';

  return (
    <div className={`admin-shell ${collapsed ? 'admin-shell--collapsed' : ''}`}>
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          <Link to="/admin" className="admin-sidebar-brand-link">
            <span className="admin-sidebar-brand-icon" aria-hidden="true">
              <AdminHubIcon size={22} />
            </span>
            {!collapsed && <span className="admin-sidebar-brand-text">管理后台</span>}
          </Link>
          <button
            type="button"
            className="admin-sidebar-collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? '展开导航' : '折叠导航'}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        <nav className="admin-sidebar-nav">
          {NAV_ITEMS.map(({ path, label, Icon, exact }) => {
            const active = isActive(path, exact);
            return (
              <Link
                key={path}
                to={path}
                className={`admin-sidebar-link ${active ? 'active' : ''}`}
                title={collapsed ? label : undefined}
              >
                <span className="admin-sidebar-link-icon">
                  <Icon size={20} />
                </span>
                {!collapsed && <span className="admin-sidebar-link-text">{label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <Link
            to="/"
            className="admin-sidebar-front-btn"
            title="返回前台"
          >
            {collapsed ? '前台' : '返回前台'}
          </Link>
          <div className="admin-sidebar-user">
            {!collapsed && <span className="admin-sidebar-username">{user?.username}</span>}
            <button
              type="button"
              onClick={handleLogout}
              className="admin-sidebar-logout"
              title="退出登录"
            >
              {collapsed ? '退出' : '退出登录'}
            </button>
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-main-inner">
          <nav className="admin-breadcrumb" aria-label="面包屑">
            <Link to="/admin">管理后台</Link>
            <span className="admin-breadcrumb-sep">/</span>
            <span className="admin-breadcrumb-current">{breadcrumbLabel}</span>
          </nav>

          {(title || subtitle || headerAction) && (
            <header className="admin-page-header">
              <div className="admin-page-header-main">
                {title && <h1 className="admin-page-title">{title}</h1>}
                {subtitle && <p className="admin-page-subtitle">{subtitle}</p>}
              </div>
              {headerAction && (
                <div className="admin-page-header-action">{headerAction}</div>
              )}
            </header>
          )}

          <div className="admin-page-body">{children}</div>
        </div>
      </main>
    </div>
  );
}

export default AdminLayout;
