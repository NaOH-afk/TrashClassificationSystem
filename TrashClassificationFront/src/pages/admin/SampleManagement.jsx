import React, { useState, useEffect, useRef } from 'react';
import AdminLayout from '../../components/AdminLayout';
import SampleImage from '../../components/admin/SampleImage';
import SampleImportModal from '../../components/admin/SampleImportModal';
import ConfirmDialog from '../../components/ConfirmDialog';
import apiService from '../../services/api';
import {
  buildSampleZipFilename,
  downloadBlobFile,
  exportSamplesAsZip,
} from '../../utils/sampleExport';

const PAGE_SIZE = 20;
const SPLITS = ['train', 'val', 'test'];
const CORRECTION_SOURCE = 'recognition_correction';

const SOURCE_LABELS = {
  recognition_correction: '修正回流',
  algorithm_dataset: '算法数据集',
  manual_upload: '手动上传',
};

function SourceBadge({ source }) {
  if (!source) return <span className="sample-source-badge sample-source-badge--empty">—</span>;
  const isCorrection = source === CORRECTION_SOURCE;
  return (
    <span
      className={`sample-source-badge${isCorrection ? ' sample-source-badge--correction' : ''}`}
      title={source}
    >
      {SOURCE_LABELS[source] || source}
    </span>
  );
}

const SPLIT_STYLES = {
  train: { color: '#1976D2', label: 'train' },
  val: { color: '#F59E0B', label: 'val' },
  test: { color: '#4CAF50', label: 'test' },
};

function SplitBadge({ split }) {
  const style = SPLIT_STYLES[split] || { color: '#6b7280' };
  return (
    <span className="sample-split-badge" style={{ color: style.color }}>
      {split}
    </span>
  );
}

function SplitStatsValue({ split }) {
  const train = split?.train || 0;
  const val = split?.val || 0;
  const test = split?.test || 0;
  return (
    <span className="sample-split-stats">
      <span className="sample-split-num sample-split-num--train">{train}</span>
      <span className="sample-split-sep"> / </span>
      <span className="sample-split-num sample-split-num--val">{val}</span>
      <span className="sample-split-sep"> / </span>
      <span className="sample-split-num sample-split-num--test">{test}</span>
    </span>
  );
}

function SampleManagement() {
  const [samples, setSamples] = useState([]);
  const [stats, setStats] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [filterSplit, setFilterSplit] = useState('');
  const [filterCorrectionOnly, setFilterCorrectionOnly] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(null);
  const [exportNotice, setExportNotice] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [importNotice, setImportNotice] = useState('');
  const [detail, setDetail] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [manageMode, setManageMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const filterKeyRef = useRef(`${filterSplit}|${filterCorrectionOnly}`);

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    const filterKey = `${filterSplit}|${filterCorrectionOnly}`;
    const filterChanged = filterKeyRef.current !== filterKey;
    filterKeyRef.current = filterKey;
    if (filterChanged) {
      setSelectedIds([]);
    }
    loadSamples({
      silent: !filterChanged && samples.length > 0,
    });
  }, [page, filterSplit, filterCorrectionOnly]);

  const getSampleQuery = () => ({
    split: filterSplit || undefined,
    source: filterCorrectionOnly ? CORRECTION_SOURCE : undefined,
  });

  const loadMeta = async () => {
    try {
      const [statsRes, catRes] = await Promise.all([
        apiService.getSampleStats(),
        apiService.getAdminCategories({ pageSize: 200 }),
      ]);
      setStats(statsRes.data);
      setCategories((catRes.data?.results || catRes.data || []).filter((c) => c.is_active));
    } catch (err) {
      setError(err.message || '加载统计失败');
    }
  };

  const loadSamples = async ({ silent = false, targetPage = page } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    if (!silent) setError('');
    try {
      const res = await apiService.getAdminSamples({
        page: targetPage,
        pageSize: PAGE_SIZE,
        ...getSampleQuery(),
      });
      const payload = res.data || {};
      const list = payload.results || [];
      setSamples(list);
      setTotalCount(payload.count || list.length);
      setTotalPages(Math.max(1, Math.ceil((payload.count || 0) / PAGE_SIZE)));
    } catch (err) {
      if (!silent) setError(err.message || '加载样本失败');
    } finally {
      if (silent) {
        setRefreshing(false);
      } else {
        setLoading(false);
      }
    }
  };

  const patchStatsTotal = (delta) => {
    setStats((prev) =>
      prev
        ? {
            ...prev,
            sample_total: Math.max(0, (prev.sample_total || 0) + delta),
          }
        : prev
    );
  };

  const removeSamplesLocally = (deletedIds) => {
    const deletedSet = new Set(deletedIds);
    setSamples((prev) => prev.filter((s) => !deletedSet.has(s.id)));
    setTotalCount((prevTotal) => {
      const nextTotal = Math.max(0, prevTotal - deletedIds.length);
      setTotalPages(Math.max(1, Math.ceil(nextTotal / PAGE_SIZE)));
      return nextTotal;
    });
    setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
    patchStatsTotal(-deletedIds.length);
  };

  const refillPageIfEmpty = (deletedOnPageCount) => {
    const remainingOnPage = samples.length - deletedOnPageCount;
    if (remainingOnPage > 0 || page <= 1) return;
    setPage(page - 1);
  };

  const handleImportSuccess = ({ message }) => {
    setImportNotice(message);
    loadSamples();
    loadMeta();
  };

  const openDetail = async (id) => {
    try {
      const res = await apiService.getSampleDetail(id);
      setDetail(res.data);
    } catch (err) {
      setError(err.message || '加载详情失败');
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
    const pageIds = samples.map((s) => s.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => [...new Set([...prev, ...pageIds])]);
    }
  };

  const performDeleteSingle = async (sample) => {
    const deletedOnPage = samples.some((s) => s.id === sample.id) ? 1 : 0;
    await apiService.deleteSample(sample.id);
    removeSamplesLocally([sample.id]);
    refillPageIfEmpty(deletedOnPage);
  };

  const performBulkDelete = async () => {
    const ids = [...selectedIds];
    const res = await apiService.bulkDeleteSamples(ids);
    const deleted = res.data?.deleted ?? 0;
    const deletedOnPage = samples.filter((s) => ids.includes(s.id)).length;
    const deletedIds = res.data?.ids?.length ? res.data.ids : ids;
    removeSamplesLocally(deletedIds);
    exitManageMode();
    refillPageIfEmpty(deletedOnPage);
    if (deleted === 0) {
      setError('所选样本已删除或无效，未删除任何记录');
    } else if (deleted < ids.length) {
      setExportNotice(`已删除 ${deleted} 条样本，部分无效 id 已跳过`);
    }
  };

  const runConfirmAction = async () => {
    if (!confirmDialog?.action || deleting) return;
    setDeleting(true);
    setError('');
    setExportNotice('');
    try {
      await confirmDialog.action();
      setConfirmDialog(null);
    } catch (err) {
      setError(err.message || '删除失败');
    } finally {
      setDeleting(false);
    }
  };

  const openDeleteSingleConfirm = (sample) => {
    setConfirmDialog({
      title: '删除样本',
      message: `确定删除样本 #${sample.id}？逻辑删除后不会删除磁盘图片。`,
      confirmLabel: '删除',
      danger: true,
      action: () => performDeleteSingle(sample),
    });
  };

  const openBulkDeleteConfirm = () => {
    if (!selectedIds.length) return;
    setConfirmDialog({
      title: '批量删除',
      message: `确定删除选中的 ${selectedIds.length} 条样本吗？逻辑删除后不会删除磁盘图片。`,
      confirmLabel: '删除选中',
      danger: true,
      action: performBulkDelete,
    });
  };

  const saveDetail = async () => {
    try {
      await apiService.updateSample(detail.id, {
        category_id: detail.category_id || detail.category?.id,
        split: detail.split,
        source: detail.source,
        quality_score: detail.quality_score,
      });
      setDetail(null);
      loadSamples();
    } catch (err) {
      setError(err.message || '保存失败');
    }
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    setExportProgress(null);
    setExportNotice('');
    setError('');
    try {
      const query = getSampleQuery();
      const all = await apiService.fetchAllSamples(query);
      if (!all.length) {
        setError('当前筛选条件下没有可导出的样本');
        return;
      }

      const { blob, exported, failed } = await exportSamplesAsZip(all, {
        filters: query,
        fetchImageBlob: (url) => apiService.fetchSampleImageBlob(url),
        onProgress: ({ current, total }) => {
          setExportProgress({ current, total });
        },
      });

      downloadBlobFile(
        blob,
        buildSampleZipFilename({
          source: query.source,
          split: query.split,
        })
      );

      if (failed > 0) {
        setExportNotice(`训练包已导出 ${exported} 张图片，${failed} 张下载失败已跳过`);
      } else {
        setExportNotice(`训练包已导出 ${exported} 张图片`);
      }
    } catch (err) {
      setError(err.message || '导出失败');
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  };

  const filterSummaryParts = [
    filterCorrectionOnly ? '修正回流' : null,
    filterSplit || null,
  ].filter(Boolean);

  const pageIds = samples.map((s) => s.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

  return (
    <AdminLayout title="样本管理">
      {stats && (
        <div className="sample-stats-grid">
          <div className="sample-stat-card">
            <div className="sample-stat-value">{stats.sample_total}</div>
            <div className="sample-stat-label">样本总数</div>
          </div>
          <div className="sample-stat-card">
            <div className="sample-stat-value">{stats.category_count}</div>
            <div className="sample-stat-label">细分类数</div>
          </div>
          <div className="sample-stat-card">
            <div className="sample-stat-value sample-stat-value--split">
              <SplitStatsValue split={stats.split} />
            </div>
            <div className="sample-stat-label">train / val / test</div>
          </div>
        </div>
      )}

      <div className="admin-toolbar sample-toolbar">
        <div className="admin-toolbar-left sample-toolbar-filters">
          <select
            className="admin-filter-select sample-split-filter"
            value={filterSplit}
            onChange={(e) => {
              setFilterSplit(e.target.value);
              setPage(1);
            }}
          >
            <option value="">全部分割</option>
            {SPLITS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <label className="sample-filter-checkbox">
            <input
              type="checkbox"
              checked={filterCorrectionOnly}
              onChange={(e) => {
                setFilterCorrectionOnly(e.target.checked);
                setPage(1);
              }}
            />
            <span>仅修正回流样本</span>
          </label>
        </div>
        <div className="admin-toolbar-right sample-toolbar-actions">
          <button
            type="button"
            className="btn btn-outline"
            disabled={exporting || loading}
            onClick={handleExport}
          >
            {exporting
              ? exportProgress
                ? `打包中 ${exportProgress.current}/${exportProgress.total}…`
                : '准备导出…'
              : '导出训练包'}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setShowImport(true)}>
            批量导入
          </button>
        </div>
      </div>

      {importNotice && <div className="alert alert-success">{importNotice}</div>}
      {exportNotice && <div className="alert alert-success">{exportNotice}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading && samples.length === 0 ? (
        <div className="loading admin-table-loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="admin-table-meta sample-table-meta">
            <div className="sample-table-meta-left">
              <span>共 {totalCount} 条</span>
              {filterSummaryParts.length > 0 && (
                <span className="admin-table-meta-sub">
                  筛选：{filterSummaryParts.join(' · ')}
                </span>
              )}
            </div>
            {totalCount > 0 && (
              <div className="sample-table-meta-actions">
                {manageMode ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={deleting || !samples.length}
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
                    disabled={exporting || deleting}
                    onClick={() => setManageMode(true)}
                  >
                    批量管理
                  </button>
                )}
              </div>
            )}
          </div>

          <div
            className={`category-table-container admin-table-scroll${refreshing ? ' sample-table--refreshing' : ''}`}
          >
            <table className="category-table admin-data-table sample-table">
              <thead>
                <tr>
                  {manageMode && <th className="sample-col-check">选择</th>}
                  <th className="sample-col-thumb">预览</th>
                  <th className="sample-col-id">ID</th>
                  <th className="sample-col-path">路径</th>
                  <th className="sample-col-category">类别</th>
                  <th className="sample-col-source">来源</th>
                  <th className="sample-col-split">分割</th>
                  <th className="sample-col-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {samples.length === 0 ? (
                  <tr>
                    <td colSpan={manageMode ? 8 : 7} className="admin-table-empty">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  samples.map((s) => {
                    const isSelected = selectedIds.includes(s.id);
                    return (
                    <tr
                      key={s.id}
                      className={manageMode && isSelected ? 'sample-row--selected' : undefined}
                    >
                      {manageMode && (
                        <td className="sample-col-check">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={deleting}
                            onChange={() => toggleSelect(s.id)}
                            aria-label={`选择样本 ${s.id}`}
                          />
                        </td>
                      )}
                      <td className="sample-col-thumb">
                        <SampleImage
                          sample={s}
                          alt={s.category?.name || `样本 ${s.id}`}
                          size="thumb"
                          onClick={() => openDetail(s.id)}
                        />
                      </td>
                      <td className="sample-col-id">{s.id}</td>
                      <td className="sample-col-path">
                        <span className="sample-path-cell" title={s.file_path}>
                          {s.file_path}
                        </span>
                      </td>
                      <td className="sample-col-category">
                        <span className="admin-cell-name">{s.category?.name || '-'}</span>
                      </td>
                      <td className="sample-col-source">
                        <SourceBadge source={s.source} />
                      </td>
                      <td className="sample-col-split">
                        <SplitBadge split={s.split} />
                      </td>
                      <td className="sample-col-actions">
                        <div className="action-buttons action-buttons--spaced">
                          <button
                            type="button"
                            className="btn btn-sm admin-btn-edit-outline"
                            onClick={() => openDetail(s.id)}
                          >
                            详情
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm admin-btn-delete-outline"
                            disabled={deleting || manageMode}
                            onClick={() => openDeleteSingleConfirm(s)}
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

          {totalPages > 1 && (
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
          )}
        </>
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

      <SampleImportModal
        open={showImport}
        categories={categories}
        onClose={() => setShowImport(false)}
        onSuccess={handleImportSuccess}
      />

      {detail && (
        <div className="modal-overlay" onClick={() => setDetail(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>样本详情 #{detail.id}</h2>
              <button type="button" className="modal-close" onClick={() => setDetail(null)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div className="sample-detail-preview-wrap">
                <SampleImage
                  sample={detail}
                  alt={detail.category?.name || `样本 ${detail.id}`}
                  size="preview"
                />
              </div>
              <div className="form-group">
                <label>文件路径</label>
                <input className="input" value={detail.file_path} readOnly />
              </div>
              <div className="form-group">
                <label>类别</label>
                <select
                  className="input"
                  value={detail.category_id || detail.category?.id || ''}
                  onChange={(e) => setDetail({ ...detail, category_id: Number(e.target.value) })}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>来源</label>
                <input
                  className="input"
                  value={SOURCE_LABELS[detail.source] || detail.source || '—'}
                  readOnly
                />
              </div>
              <div className="form-group">
                <label>分割</label>
                <select
                  className="input"
                  value={detail.split}
                  onChange={(e) => setDetail({ ...detail, split: e.target.value })}
                >
                  {SPLITS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setDetail(null)}>
                  关闭
                </button>
                <button type="button" className="btn btn-primary" onClick={saveDetail}>
                  保存标签
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

export default SampleManagement;
