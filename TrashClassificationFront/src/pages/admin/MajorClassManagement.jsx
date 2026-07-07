import React, { useState, useEffect } from 'react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/api';

const OFFICIAL_MAJOR_COLORS = {
  可回收垃圾: '#2196F3',
  厨余垃圾: '#4CAF50',
  有害垃圾: '#F44336',
  其他垃圾: '#111827',
};

function getMajorClassNameStyle(name) {
  const color = OFFICIAL_MAJOR_COLORS[name];
  if (!color) return { fontWeight: 600 };
  return { color, fontWeight: 600 };
}

function MajorClassManagement() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', code: '' });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.getAdminMajorClasses({ pageSize: 100 });
      const data = res.data;
      setItems(Array.isArray(data) ? data : data?.results || []);
    } catch (err) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const openModal = (item = null) => {
    setEditing(item);
    setForm(item ? { name: item.name, code: item.code } : { name: '', code: '' });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiService.updateMajorClass(editing.id, form);
      } else {
        await apiService.createMajorClass(form);
      }
      setShowModal(false);
      loadData();
    } catch (err) {
      setError(err.message || '保存失败');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError('');
    try {
      await apiService.deleteMajorClass(deleteTarget.id);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      setError(err.message || '删除失败');
    }
  };

  const addButton = (
    <button type="button" className="btn btn-primary" onClick={() => openModal()}>
      + 新增大类
    </button>
  );

  return (
    <AdminLayout
      title="四大类管理"
      subtitle="管理可回收、厨余、有害、其他四大类"
      headerAction={addButton}
    >
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading admin-table-loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="admin-table-meta">
            <span>共 {items.length} 条</span>
          </div>

          <div className="category-table-container admin-table-scroll">
            <table className="category-table admin-data-table major-class-table">
              <thead>
                <tr>
                  <th className="major-col-id">ID</th>
                  <th className="major-col-name">名称</th>
                  <th className="major-col-code">编码</th>
                  <th className="major-col-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="admin-table-empty">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  items.map((row) => (
                    <tr key={row.id}>
                      <td className="major-col-id">{row.id}</td>
                      <td className="major-col-name">
                        <span className="admin-cell-name" style={getMajorClassNameStyle(row.name)}>
                          {row.name}
                        </span>
                      </td>
                      <td className="major-col-code">
                        <code className="code-tag">{row.code}</code>
                      </td>
                      <td className="major-col-actions">
                        <div className="action-buttons action-buttons--spaced">
                          <button
                            type="button"
                            className="btn btn-sm admin-btn-edit-outline"
                            onClick={() => openModal(row)}
                          >
                            编辑
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm admin-btn-delete-outline"
                            onClick={() => setDeleteTarget(row)}
                          >
                            删除
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal-content admin-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>确认删除</h3>
            <p className="admin-confirm-text">
              确定删除大类「{deleteTarget.name}」？此操作不可轻易撤销。
            </p>
            <div className="admin-confirm-actions">
              <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)}>
                取消
              </button>
              <button type="button" className="btn admin-btn-delete-solid" onClick={confirmDelete}>
                确定删除
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? '编辑大类' : '新增大类'}</h2>
              <button type="button" className="modal-close" onClick={() => setShowModal(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit} className="modal-body">
              <div className="form-group">
                <label>名称 *</label>
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label>编码 *</label>
                <input
                  className="input"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  required
                  placeholder="recyclable"
                />
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export default MajorClassManagement;
