import React from 'react';
import { Link } from 'react-router-dom';
import AdminLayout, { ADMIN_MODULES } from '../../components/AdminLayout';

function AdminHub() {
  return (
    <AdminLayout title="管理后台" subtitle="选择模块进行管理操作">
      <div className="admin-hub-grid">
        {ADMIN_MODULES.map(({ path, label, Icon }) => (
          <Link key={path} to={path} className="admin-hub-card">
            <span className="admin-hub-icon">
              <Icon size={48} />
            </span>
            <span className="admin-hub-label">{label}</span>
          </Link>
        ))}
      </div>
    </AdminLayout>
  );
}

export default AdminHub;
