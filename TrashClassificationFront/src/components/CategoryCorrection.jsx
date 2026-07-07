import React, { useState, useEffect, useMemo } from 'react';
import apiService from '../services/api';
import { getWasteType } from '../constants/wasteTypes';

function CategoryCorrection({
  open,
  recordId,
  onSuccess,
  onCancel,
}) {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedId(null);
    setError('');
    loadCategories();
  }, [open, recordId]);

  const loadCategories = async () => {
    setLoading(true);
    try {
      const data = await apiService.getCategories();
      setCategories((data.data || []).filter((c) => c.is_active));
    } catch (err) {
      setError(err.message || '加载分类失败');
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.major_class?.name?.toLowerCase().includes(q) ||
        c.code?.toLowerCase().includes(q)
    );
  }, [categories, query]);

  const handleSubmit = async () => {
    if (!selectedId || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await apiService.correctRecord(recordId, selectedId);
      onSuccess(res.data);
    } catch (err) {
      setError(err.message || '修正失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="modal-overlay category-correction-overlay"
      onClick={submitting ? undefined : onCancel}
    >
      <div
        className="modal-content category-correction-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-correction-title"
      >
        <div className="category-correction-header">
          <h3 id="category-correction-title" className="category-correction-title">
            修正分类
          </h3>
          <button
            type="button"
            className="modal-close"
            disabled={submitting}
            onClick={onCancel}
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        <p className="category-correction-hint">
          分类不对？请选择正确的垃圾类别，我们会据此更新展示结果。
        </p>

        <div className="category-correction-search">
          <input
            type="search"
            className="input"
            placeholder="搜索类别名称或大类…"
            value={query}
            disabled={loading || submitting}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {error && <div className="alert alert-error category-correction-alert">{error}</div>}

        <div className="category-correction-list-wrap">
          {loading ? (
            <div className="category-correction-loading">
              <div className="spinner" />
            </div>
          ) : filtered.length > 0 ? (
            <ul className="category-correction-list">
              {filtered.map((cat) => {
                const majorName = cat.major_class?.name || '其他垃圾';
                const typeStyle = getWasteType(majorName);
                const isSelected = selectedId === cat.id;
                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      className={`category-correction-item${isSelected ? ' category-correction-item--selected' : ''}`}
                      disabled={submitting}
                      onClick={() => setSelectedId(cat.id)}
                    >
                      <span
                        className="category-correction-item-icon"
                        style={{ backgroundColor: typeStyle.bgTint }}
                      >
                        {typeStyle.svg ? (
                          <img src={typeStyle.svg} alt="" />
                        ) : null}
                      </span>
                      <span className="category-correction-item-main">
                        <span className="category-correction-item-name">{cat.name}</span>
                        <span
                          className="category-correction-item-major"
                          style={{ color: typeStyle.color }}
                        >
                          {majorName}
                        </span>
                      </span>
                      {isSelected && (
                        <span className="category-correction-item-check" aria-hidden="true">
                          ✓
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="category-correction-empty">未找到匹配的类别</p>
          )}
        </div>

        <div className="category-correction-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={submitting}
            onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!selectedId || submitting}
            onClick={handleSubmit}
          >
            {submitting ? '提交中…' : '确认修正'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CategoryCorrection;
