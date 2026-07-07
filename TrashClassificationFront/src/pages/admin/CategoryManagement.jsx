import React, { useState, useEffect, useMemo } from 'react';
import AdminLayout from '../../components/AdminLayout';
import apiService from '../../services/api';
import { SearchIcon } from '../../components/AppIcons';
import { getWasteType } from '../../constants/wasteTypes';

const PAGE_SIZE = 20;

function SortIndicator({ active, dir }) {
  if (!active) return <span className="admin-sort-icon">↕</span>;
  return <span className="admin-sort-icon admin-sort-icon--active">{dir === 'asc' ? '↑' : '↓'}</span>;
}

function CategoryManagement() {
  const [categories, setCategories] = useState([]);
  const [majorClasses, setMajorClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClassId, setFilterClassId] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [sort, setSort] = useState({ field: 'code', dir: 'asc' });
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showModal, setShowModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    disposal_tip: '',
    major_class_id: '',
    is_active: true,
  });

  useEffect(() => {
    loadMajorClasses();
  }, []);

  useEffect(() => {
    loadCategories();
  }, [page, filterClassId, showInactive]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [page, filterClassId, showInactive, categories]);

  const loadMajorClasses = async () => {
    try {
      const res = await apiService.getAdminMajorClasses({ pageSize: 100 });
      const data = res.data;
      const list = Array.isArray(data) ? data : data?.results || [];
      setMajorClasses(list);
      if (list.length && !formData.major_class_id) {
        setFormData((f) => ({ ...f, major_class_id: list[0].id }));
      }
    } catch {
      setMajorClasses([
        { id: 1, name: '可回收垃圾', code: 'recyclable' },
        { id: 2, name: '厨余垃圾', code: 'kitchen' },
        { id: 3, name: '有害垃圾', code: 'hazardous' },
        { id: 4, name: '其他垃圾', code: 'other' },
      ]);
    }
  };

  const loadCategories = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.getAdminCategories({
        page,
        pageSize: PAGE_SIZE,
        majorClassId: filterClassId || undefined,
        isActive: showInactive ? undefined : true,
      });
      const payload = res.data || {};
      const list = payload.results || [];
      setTotalCount(payload.count || list.length);
      setTotalPages(Math.max(1, Math.ceil((payload.count || list.length) / PAGE_SIZE)));
      setCategories(list);
    } catch (err) {
      setError(err.message || '加载分类失败');
    } finally {
      setLoading(false);
    }
  };

  const displayCategories = useMemo(() => {
    let list = [...categories];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q)
      );
    }
    list.sort((a, b) => {
      let va;
      let vb;
      if (sort.field === 'major_class') {
        va = a.major_class?.name || '';
        vb = b.major_class?.name || '';
      } else {
        va = a[sort.field] || '';
        vb = b[sort.field] || '';
      }
      const cmp = String(va).localeCompare(String(vb), 'zh-CN');
      return sort.dir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [categories, searchQuery, sort]);

  const toggleSort = (field) => {
    setSort((prev) =>
      prev.field === field
        ? { field, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { field, dir: 'asc' }
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === displayCategories.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(displayCategories.map((c) => c.id)));
    }
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleActive = async (category) => {
    try {
      await apiService.toggleCategoryActive(category.id, !category.is_active);
      loadCategories();
    } catch (err) {
      setError(err.message || '更新状态失败');
    }
  };

  const handleBulkActive = async (active) => {
    try {
      await Promise.all(
        [...selectedIds].map((id) => {
          const cat = categories.find((c) => c.id === id);
          if (cat && cat.is_active !== active) {
            return apiService.toggleCategoryActive(id, active);
          }
          return Promise.resolve();
        })
      );
      setSelectedIds(new Set());
      loadCategories();
    } catch (err) {
      setError(err.message || '批量更新失败');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.bulk) {
        await Promise.all(deleteTarget.ids.map((id) => apiService.deleteCategory(id)));
        setSelectedIds(new Set());
      } else {
        await apiService.deleteCategory(deleteTarget.id);
      }
      setDeleteTarget(null);
      loadCategories();
    } catch (err) {
      setError(err.message || '删除失败');
    }
  };

  const openModal = (category = null) => {
    if (category) {
      setEditingCategory(category);
      setFormData({
        name: category.name,
        code: category.code,
        description: category.description || '',
        disposal_tip: category.disposal_tip || '',
        major_class_id: category.major_class?.id || majorClasses[0]?.id,
        is_active: category.is_active !== false,
      });
    } else {
      setEditingCategory(null);
      setFormData({
        name: '',
        code: '',
        description: '',
        disposal_tip: '',
        major_class_id: majorClasses[0]?.id || '',
        is_active: true,
      });
    }
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        name: formData.name,
        code: formData.code,
        description: formData.description,
        disposal_tip: formData.disposal_tip,
        major_class: formData.major_class_id,
        is_active: formData.is_active,
      };
      if (editingCategory) {
        await apiService.updateCategory(editingCategory.id, payload);
      } else {
        await apiService.createCategory(payload);
      }
      setShowModal(false);
      loadCategories();
    } catch (err) {
      setError(err.message || '保存失败');
    }
  };

  const filterMajorStyle = filterClassId
    ? getWasteType(majorClasses.find((m) => String(m.id) === String(filterClassId))?.name)
    : null;

  const allSelected =
    displayCategories.length > 0 && selectedIds.size === displayCategories.length;

  return (
    <AdminLayout title="细分类管理">
      <div className="admin-toolbar">
        <div className="admin-toolbar-left">
          <button type="button" className="btn btn-primary" onClick={() => openModal()}>
            + 新增细分类
          </button>
        </div>
        <div className="admin-toolbar-right">
          <div className="admin-search-wrap">
            <span className="admin-search-icon" aria-hidden="true">
              <SearchIcon size={18} />
            </span>
            <input
              type="text"
              className="admin-search-input"
              placeholder="搜索名称或编码（当前页）..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="admin-filter-group">
            <div className="admin-filter-select-wrap">
              {filterMajorStyle && (
                <span
                  className="admin-filter-dot"
                  style={{ backgroundColor: filterMajorStyle.color }}
                  aria-hidden="true"
                />
              )}
              <select
                className="admin-filter-select"
                value={filterClassId}
                onChange={(e) => {
                  setFilterClassId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部大类</option>
                {majorClasses.map((m) => {
                  const t = getWasteType(m.name);
                  return (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  );
                })}
              </select>
            </div>
            <label className="admin-filter-checkbox">
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(e) => {
                  setShowInactive(e.target.checked);
                  setPage(1);
                }}
              />
              显示已停用
            </label>
          </div>
          <button
            type="button"
            className="btn btn-outline admin-refresh-btn"
            onClick={loadCategories}
          >
            刷新
          </button>
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="admin-batch-bar">
          <span className="admin-batch-count">已选 {selectedIds.size} 条</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleBulkActive(true)}>
            批量启用
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => handleBulkActive(false)}>
            批量停用
          </button>
          <button
            type="button"
            className="btn btn-sm admin-btn-delete-outline"
            onClick={() => setDeleteTarget({ bulk: true, ids: [...selectedIds] })}
          >
            批量删除
          </button>
          <button type="button" className="admin-batch-clear" onClick={() => setSelectedIds(new Set())}>
            取消选择
          </button>
        </div>
      )}

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading admin-table-loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="admin-table-meta">
            <span>共 {totalCount} 条</span>
            {searchQuery.trim() && (
              <span className="admin-table-meta-sub">
                当前页筛选后 {displayCategories.length} 条
              </span>
            )}
          </div>

          <div className="category-table-container admin-table-scroll">
            <table className="category-table admin-data-table">
              <thead>
                <tr>
                  <th className="admin-col-check">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      aria-label="全选"
                    />
                  </th>
                  <th>
                    <button type="button" className="admin-th-sort" onClick={() => toggleSort('code')}>
                      编码 <SortIndicator active={sort.field === 'code'} dir={sort.dir} />
                    </button>
                  </th>
                  <th>
                    <button type="button" className="admin-th-sort" onClick={() => toggleSort('name')}>
                      名称 <SortIndicator active={sort.field === 'name'} dir={sort.dir} />
                    </button>
                  </th>
                  <th>
                    <button type="button" className="admin-th-sort" onClick={() => toggleSort('major_class')}>
                      大类 <SortIndicator active={sort.field === 'major_class'} dir={sort.dir} />
                    </button>
                  </th>
                  <th>启用</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {displayCategories.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="admin-table-empty">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  displayCategories.map((cat) => {
                    const typeStyle = getWasteType(cat.major_class?.name);
                    return (
                      <tr key={cat.id} className={selectedIds.has(cat.id) ? 'row-selected' : ''}>
                        <td className="admin-col-check">
                          <input
                            type="checkbox"
                            checked={selectedIds.has(cat.id)}
                            onChange={() => toggleSelect(cat.id)}
                            aria-label={`选择 ${cat.name}`}
                          />
                        </td>
                        <td>
                          <code className="code-tag">{cat.code}</code>
                        </td>
                        <td className="admin-cell-name">{cat.name}</td>
                        <td>
                          <span
                            className="major-class-tag"
                            style={{
                              color: typeStyle.color,
                              backgroundColor: typeStyle.bgTint,
                            }}
                          >
                            {cat.major_class?.name}
                          </span>
                        </td>
                        <td>
                          <label className="toggle-switch toggle-switch--table">
                            <input
                              type="checkbox"
                              checked={cat.is_active}
                              onChange={() => handleToggleActive(cat)}
                            />
                            <span className="toggle-slider" />
                          </label>
                        </td>
                        <td>
                          <div className="action-buttons action-buttons--spaced">
                            <button
                              type="button"
                              className="btn btn-sm admin-btn-edit-outline"
                              onClick={() => openModal(cat)}
                            >
                              编辑
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm admin-btn-delete-outline"
                              onClick={() => setDeleteTarget(cat)}
                            >
                              删除
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="admin-table-footer">
            <span className="admin-table-footer-count">
              第 {page} / {totalPages} 页，共 {totalCount} 条
            </span>
            <div className="pagination admin-table-pagination">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                上一页
              </button>
              <span className="pagination-info">{page} / {totalPages}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          </div>
        </>
      )}

      {deleteTarget && (
        <div className="modal-overlay" onClick={() => setDeleteTarget(null)}>
          <div className="modal-content admin-confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3>确认删除</h3>
            <p className="admin-confirm-text">
              {deleteTarget.bulk
                ? `确定软删除选中的 ${deleteTarget.ids.length} 条分类？此操作不可轻易撤销。`
                : `确定软删除分类「${deleteTarget.name}」？此操作不可轻易撤销。`}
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
              <h2>{editingCategory ? '编辑细分类' : '新增细分类'}</h2>
              <button type="button" className="modal-close" onClick={() => setShowModal(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit} className="modal-body">
              <div className="form-row">
                <div className="form-group">
                  <label>名称 *</label>
                  <input
                    className="input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>编码</label>
                  <input
                    className="input"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>所属大类 *</label>
                <select
                  className="input"
                  value={formData.major_class_id}
                  onChange={(e) =>
                    setFormData({ ...formData, major_class_id: Number(e.target.value) })
                  }
                >
                  {majorClasses.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>描述</label>
                <textarea
                  className="input textarea"
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label>投放提示</label>
                <textarea
                  className="input textarea"
                  rows={2}
                  value={formData.disposal_tip}
                  onChange={(e) => setFormData({ ...formData, disposal_tip: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  />
                  启用
                </label>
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

export default CategoryManagement;
