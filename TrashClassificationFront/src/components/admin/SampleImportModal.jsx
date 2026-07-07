import React, { useRef, useState } from 'react';
import apiService from '../../services/api';

const SPLITS = [
  { value: 'all', label: '全部分割 (train / val / test)' },
  { value: 'train', label: 'train' },
  { value: 'val', label: 'val' },
  { value: 'test', label: 'test' },
];

const UPLOAD_SPLITS = [
  { value: 'train', label: 'train（训练集）' },
  { value: 'val', label: 'val（验证集）' },
  { value: 'test', label: 'test（测试集）' },
];

const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

function formatPreviewMessage(data) {
  if (!data) return '';
  const parts = [
    `扫描 ${data.scanned} 张图片`,
    `可新增 ${data.to_import} 条`,
    `已存在 ${data.skipped_existing} 条`,
  ];
  if (data.skipped_unmapped > 0) {
    parts.push(`无匹配类别 ${data.skipped_unmapped} 张`);
  }
  return parts.join('，');
}

function createUploadItem(file) {
  return {
    id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
    file,
    previewUrl: URL.createObjectURL(file),
  };
}

function revokeItems(items) {
  items.forEach((item) => {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  });
}

function isImageFile(file) {
  return file?.type?.startsWith('image/');
}

export default function SampleImportModal({ open, categories, onClose, onSuccess }) {
  const [mode, setMode] = useState('scan');
  const [split, setSplit] = useState('all');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const [uploadItems, setUploadItems] = useState([]);
  const [manualCategoryId, setManualCategoryId] = useState('');
  const [manualSplit, setManualSplit] = useState('train');
  const fileInputRef = useRef(null);

  if (!open) return null;

  const selectedCategory = categories.find(
    (c) => String(c.id) === String(manualCategoryId)
  );
  const targetPath = selectedCategory
    ? `dataset/processed/${manualSplit}/${selectedCategory.name}/`
    : `dataset/processed/${manualSplit}/{类别名}/`;

  const resetState = () => {
    setPreview(null);
    setError('');
    revokeItems(uploadItems);
    setUploadItems([]);
    setManualCategoryId('');
    setManualSplit('train');
    setSplit('all');
    setMode('scan');
    setDragOver(false);
  };

  const handleClose = () => {
    if (loading) return;
    resetState();
    onClose();
  };

  const addUploadFiles = (fileList) => {
    const incoming = Array.from(fileList || []).filter(isImageFile);
    if (!incoming.length) {
      setError('请拖入或选择图片文件（jpg / png / webp）');
      return;
    }
    setError('');
    setUploadItems((prev) => {
      const next = [...prev];
      incoming.forEach((file) => next.push(createUploadItem(file)));
      return next;
    });
  };

  const removeUploadItem = (id) => {
    setUploadItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handlePreview = async () => {
    setLoading(true);
    setError('');
    setPreview(null);
    try {
      const res = await apiService.scanImportSamples({ split, dryRun: true });
      setPreview(res.data);
    } catch (err) {
      setError(err.message || '预览失败');
    } finally {
      setLoading(false);
    }
  };

  const handleScanImport = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.scanImportSamples({ split, dryRun: false });
      const data = res.data || {};
      onSuccess?.({
        type: 'scan',
        message: `导入完成：新增 ${data.imported ?? 0} 条，已存在跳过 ${data.skipped_existing ?? 0} 条`,
      });
      handleClose();
    } catch (err) {
      setError(err.message || '导入失败');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadImport = async () => {
    if (!uploadItems.length) {
      setError('请先拖入或选择图片');
      return;
    }
    if (!manualCategoryId) {
      setError('请选择类别');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await apiService.uploadSampleImages(
        uploadItems.map((item) => item.file),
        {
          categoryId: Number(manualCategoryId),
          split: manualSplit,
        }
      );
      const data = res.data || {};
      onSuccess?.({
        type: 'upload',
        message: `上传完成：成功 ${data.imported ?? 0} 张，跳过 ${data.skipped ?? 0} 张，保存至 ${data.target_dir || targetPath}`,
      });
      handleClose();
    } catch (err) {
      setError(err.message || '上传失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal modal-wide sample-import-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>导入样本</h2>
          <button type="button" className="modal-close" onClick={handleClose} disabled={loading}>
            ×
          </button>
        </div>

        <div className="modal-body">
          <div className="sample-import-tabs">
            <button
              type="button"
              className={`sample-import-tab${mode === 'scan' ? ' sample-import-tab--active' : ''}`}
              onClick={() => {
                setMode('scan');
                setError('');
              }}
              disabled={loading}
            >
              扫描数据集
            </button>
            <button
              type="button"
              className={`sample-import-tab${mode === 'upload' ? ' sample-import-tab--active' : ''}`}
              onClick={() => {
                setMode('upload');
                setError('');
              }}
              disabled={loading}
            >
              上传图片
            </button>
          </div>

          {mode === 'scan' ? (
            <>
              <div className="sample-import-guide">
                <p>
                  系统将自动扫描服务器上的数据集目录，按文件夹名称匹配细分类并登记样本（不复制、不移动文件）。
                </p>
                <code className="sample-import-path">media/dataset/processed/&#123;split&#125;/&#123;类别名&#125;/图片.jpg</code>
              </div>

              <div className="form-group">
                <label>导入范围</label>
                <select
                  className="input"
                  value={split}
                  onChange={(e) => {
                    setSplit(e.target.value);
                    setPreview(null);
                  }}
                  disabled={loading}
                >
                  {SPLITS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              {preview && (
                <div className="sample-import-preview">
                  <div className="sample-import-preview-summary">{formatPreviewMessage(preview)}</div>
                  {preview.unmapped_folders?.length > 0 && (
                    <div className="sample-import-preview-warn">
                      <span>未匹配到细分类的文件夹：</span>
                      <span>{preview.unmapped_folders.slice(0, 8).join('、')}</span>
                      {preview.unmapped_folders.length > 8 && <span> 等</span>}
                    </div>
                  )}
                  {preview.processed_dir && (
                    <div className="sample-import-preview-dir">扫描目录：{preview.processed_dir}</div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="help-note">
                拖入本地图片，选择类别与数据集划分后，系统将保存到服务器对应目录并自动登记样本。
              </p>

              <div
                className={`sample-upload-dropzone${dragOver ? ' sample-upload-dropzone--active' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  addUploadFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="sample-upload-dropzone-title">拖入图片到此处</div>
                <div className="sample-upload-dropzone-hint">或点击选择文件，支持 jpg / png / webp，可多选</div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={IMAGE_ACCEPT}
                  multiple
                  hidden
                  onChange={(e) => {
                    addUploadFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {uploadItems.length > 0 && (
                <div className="sample-upload-preview-list">
                  {uploadItems.map((item) => (
                    <div key={item.id} className="sample-upload-preview-item">
                      <img src={item.previewUrl} alt={item.file.name} />
                      <button
                        type="button"
                        className="sample-upload-preview-remove"
                        onClick={() => removeUploadItem(item.id)}
                        disabled={loading}
                        aria-label="移除图片"
                      >
                        ×
                      </button>
                      <span className="sample-upload-preview-name" title={item.file.name}>
                        {item.file.name}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="form-group">
                <label>类别</label>
                <select
                  className="input"
                  value={manualCategoryId}
                  onChange={(e) => setManualCategoryId(e.target.value)}
                  disabled={loading}
                >
                  <option value="">请选择类别</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label>保存到目录（split）</label>
                <select
                  className="input"
                  value={manualSplit}
                  onChange={(e) => setManualSplit(e.target.value)}
                  disabled={loading}
                >
                  {UPLOAD_SPLITS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sample-upload-target">
                <span className="sample-upload-target-label">目标路径</span>
                <code className="sample-import-path">{targetPath}</code>
              </div>
            </>
          )}

          {error && <div className="alert alert-error sample-import-error">{error}</div>}

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={handleClose} disabled={loading}>
              取消
            </button>
            {mode === 'scan' ? (
              <>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handlePreview}
                  disabled={loading}
                >
                  {loading && !preview ? '扫描中…' : '预览扫描'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleScanImport}
                  disabled={loading || (preview && preview.to_import === 0)}
                >
                  {loading ? '导入中…' : '开始导入'}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleUploadImport}
                disabled={loading || !uploadItems.length}
              >
                {loading ? '上传中…' : `上传 ${uploadItems.length || ''} 张图片`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
