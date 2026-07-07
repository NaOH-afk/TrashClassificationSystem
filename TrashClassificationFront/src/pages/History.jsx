import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import apiService from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  getEffectiveCategoryName,
  getEffectiveMajorClassName,
} from '../utils/recordHelpers';

const WASTE_TYPES = {
  '有害垃圾': { svg: '/svg/有害垃圾.svg', className: 'waste-type-harmful' },
  '可回收垃圾': { svg: '/svg/可回收垃圾.svg', className: 'waste-type-recyclable' },
  '厨余垃圾': { svg: '/svg/厨余垃圾.svg', className: 'waste-type-food' },
  '其他垃圾': { svg: '/svg/其他垃圾.svg', className: 'waste-type-other' }
};

const PAGE_SIZE = 10;

function History() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [manageMode, setManageMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);

  useEffect(() => {
    loadHistory(page);
  }, [page]);

  const loadHistory = async (pageNum) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getRecords({ page: pageNum, pageSize: PAGE_SIZE });
      const payload = data.data || {};
      setRecords(payload.results || []);
      setTotalCount(payload.count || 0);
      const pages = Math.max(1, Math.ceil((payload.count || 0) / PAGE_SIZE));
      setTotalPages(pages);
      setSelectedIds((prev) => prev.filter((id) => (payload.results || []).some((r) => r.id === id)));
    } catch (err) {
      setError(err.message || '加载历史记录失败');
    } finally {
      setLoading(false);
    }
  };

  const exitManageMode = () => {
    setManageMode(false);
    setSelectedIds([]);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = records.map((r) => r.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...pageIds])]);
    }
  };

  const performDeleteSingle = async (record) => {
    await apiService.deleteRecord(record.id);
    const nextPage = records.length === 1 && page > 1 ? page - 1 : page;
    if (nextPage !== page) {
      setPage(nextPage);
    } else {
      await loadHistory(page);
    }
    setSelectedIds((prev) => prev.filter((id) => id !== record.id));
  };

  const performBulkDelete = async () => {
    await apiService.bulkDeleteRecords({ ids: selectedIds });
    exitManageMode();
    const nextPage = records.length <= selectedIds.length && page > 1 ? page - 1 : page;
    if (nextPage !== page) {
      setPage(nextPage);
    } else {
      await loadHistory(page);
    }
  };

  const performDeleteAll = async () => {
    await apiService.bulkDeleteRecords({ all: true });
    exitManageMode();
    setPage(1);
    await loadHistory(1);
  };

  const runConfirmAction = async () => {
    if (!confirmDialog?.action || deleting) return;
    setDeleting(true);
    setError('');
    try {
      await confirmDialog.action();
      setConfirmDialog(null);
    } catch (err) {
      setError(err.message || '操作失败');
    } finally {
      setDeleting(false);
    }
  };

  const openDeleteSingleConfirm = (record, e) => {
    e?.preventDefault();
    e?.stopPropagation();
    const name = getEffectiveCategoryName(record);
    setConfirmDialog({
      title: '删除记录',
      message: `确定删除「${name}」这条识别记录吗？删除后不可恢复。`,
      confirmLabel: '删除',
      danger: true,
      action: () => performDeleteSingle(record),
    });
  };

  const openBulkDeleteConfirm = () => {
    if (!selectedIds.length) return;
    setConfirmDialog({
      title: '批量删除',
      message: `确定删除选中的 ${selectedIds.length} 条记录吗？删除后不可恢复。`,
      confirmLabel: '删除选中',
      danger: true,
      action: performBulkDelete,
    });
  };

  const openDeleteAllConfirm = () => {
    if (!totalCount) return;
    setConfirmDialog({
      title: '清空全部',
      message: `确定清空全部 ${totalCount} 条识别记录吗？此操作不可恢复。`,
      confirmLabel: '清空全部',
      danger: true,
      action: performDeleteAll,
    });
  };

  const getWasteTypeStyle = (majorClassName) => {
    if (!majorClassName) return WASTE_TYPES['其他垃圾'];
    return WASTE_TYPES[majorClassName] || WASTE_TYPES['其他垃圾'];
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const pageIds = records.map((r) => r.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  return (
    <div className="history-page">
      <div className="history-header">
        <div className="history-header-left">
          <h1 className="page-title">识别历史</h1>
          {totalCount > 0 && (
            <span className="history-count">共 {totalCount} 条</span>
          )}
        </div>
        {totalCount > 0 && (
          <div className="history-header-actions">
            {manageMode ? (
              <>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={deleting || !records.length}
                  onClick={toggleSelectAllOnPage}
                >
                  {allPageSelected ? '取消全选' : '全选本页'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm history-btn-danger"
                  disabled={deleting || !selectedIds.length}
                  onClick={openBulkDeleteConfirm}
                >
                  {deleting ? '删除中…' : `删除选中 (${selectedIds.length})`}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm history-btn-danger"
                  disabled={deleting}
                  onClick={openDeleteAllConfirm}
                >
                  清空全部
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={deleting}
                  onClick={exitManageMode}
                >
                  完成
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setManageMode(true)}
              >
                批量管理
              </button>
            )}
          </div>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="loading">
          <div className="spinner"></div>
        </div>
      ) : records.length > 0 ? (
        <>
          <div className="history-list">
            {records.map((record) => {
              const majorName = getEffectiveMajorClassName(record);
              const typeStyle = getWasteTypeStyle(majorName);
              const categoryName = getEffectiveCategoryName(record);
              const isSelected = selectedIds.includes(record.id);
              return (
                <div
                  key={record.id}
                  className={`history-item ${manageMode ? 'history-item--manage' : ''} ${isSelected ? 'history-item--selected' : ''}`}
                >
                  {manageMode && (
                    <label className="history-item-check">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={deleting}
                        onChange={() => toggleSelect(record.id)}
                      />
                    </label>
                  )}
                  <Link
                    to={manageMode ? '#' : `/history/${record.id}`}
                    className="history-item-link history-item-main"
                    onClick={(e) => {
                      if (manageMode) {
                        e.preventDefault();
                        toggleSelect(record.id);
                      }
                    }}
                  >
                    <img
                      src={record.image_url || 'https://picsum.photos/id/100/120/120'}
                      alt="识别图片"
                      className="history-image"
                      onError={(e) => {
                        e.target.src = 'https://picsum.photos/id/100/120/120';
                      }}
                    />
                    <div className="history-info">
                      <div className="history-category">
                        {typeStyle.svg ? (
                          <img
                            src={typeStyle.svg}
                            alt={majorName}
                            style={{ width: 20, height: 20, objectFit: 'contain', verticalAlign: 'middle' }}
                          />
                        ) : (
                          typeStyle.icon
                        )}
                        {categoryName}
                        {record.is_corrected && (
                          <span className="correction-badge correction-badge--inline">已修正</span>
                        )}
                      </div>
                      <div className="history-meta">
                        <span>大类: {majorName}</span>
                        <span>来源: {record.source || 'upload'}</span>
                        <span>耗时: {record.inference_ms}ms</span>
                      </div>
                      <div className="history-confidence">
                        <span>置信度:</span>
                        <div className="confidence-mini">
                          <div
                            className="confidence-mini-fill"
                            style={{ width: `${(record.confidence || 0) * 100}%` }}
                          />
                        </div>
                        <span>{((record.confidence || 0) * 100).toFixed(1)}%</span>
                      </div>
                      <div className="history-date">{formatDate(record.created_at)}</div>
                    </div>
                    {!manageMode && <span className="history-item-arrow">›</span>}
                  </Link>
                  {!manageMode && (
                    <button
                      type="button"
                      className="history-item-delete"
                      disabled={deleting}
                      onClick={(e) => openDeleteSingleConfirm(record, e)}
                      aria-label="删除记录"
                    >
                      删除
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page <= 1 || deleting}
                onClick={() => setPage((p) => p - 1)}
              >
                上一页
              </button>
              <span className="pagination-info">
                第 {page} / {totalPages} 页
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={page >= totalPages || deleting}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="empty-state">
          <p className="empty-text">暂无识别历史</p>
          <p className="empty-hint">开始上传图片进行垃圾分类识别吧！</p>
        </div>
      )}
      <ConfirmDialog
        open={!!confirmDialog}
        title={confirmDialog?.title}
        message={confirmDialog?.message}
        confirmLabel={confirmDialog?.confirmLabel}
        danger={confirmDialog?.danger}
        loading={deleting}
        onConfirm={runConfirmAction}
        onCancel={() => !deleting && setConfirmDialog(null)}
      />
    </div>
  );
}

export default History;
