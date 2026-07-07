import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import apiService from '../services/api';
import CategoryCorrection from '../components/CategoryCorrection';
import ConfirmDialog from '../components/ConfirmDialog';
import { getWasteType } from '../constants/wasteTypes';
import {
  getDisposalTipFromRecord,
  getEffectiveCategoryName,
  getEffectiveMajorClassName,
} from '../utils/recordHelpers';

const SOURCE_LABELS = {
  upload: '本地上传',
  camera: '拍照',
};

function RecordDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionSuccess, setCorrectionSuccess] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    loadDetail();
  }, [id]);

  const loadDetail = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getRecordDetail(id);
      setRecord(data.data);
    } catch (err) {
      setError(err.message || '加载记录详情失败');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  const getTop3 = () => {
    if (record?.top3_json?.length) return record.top3_json;
    if (record?.top3?.length) return record.top3;
    return [];
  };

  const getCategoryName = () => getEffectiveCategoryName(record);

  const getMajorClassName = () => getEffectiveMajorClassName(record);

  const getDisposalTip = () => getDisposalTipFromRecord(record);

  const handleCorrectionSuccess = (updatedRecord) => {
    setRecord(updatedRecord);
    setCorrectionOpen(false);
    setCorrectionSuccess('分类已更新');
  };

  const handleDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    setError('');
    try {
      await apiService.deleteRecord(id);
      navigate('/history');
    } catch (err) {
      setError(err.message || '删除失败');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="loading record-detail-loading">
        <div className="spinner"></div>
      </div>
    );
  }

  if (error || !record) {
    return (
      <div className="record-detail-page">
        <div className="record-detail-header">
          <Link to="/history" className="back-link">← 返回历史</Link>
        </div>
        <div className="alert alert-error">{error || '记录不存在'}</div>
      </div>
    );
  }

  const majorName = getMajorClassName();
  const typeStyle = getWasteType(majorName);
  const top3 = getTop3();
  const confidencePct = ((record.confidence || 0) * 100).toFixed(1);
  const disposalTip = getDisposalTip();

  return (
    <div className="record-detail-page">
      <div className="record-detail-header">
        <Link to="/history" className="back-link">← 返回历史</Link>
        <h1 className="record-detail-title">识别详情</h1>
      </div>

      <div className="record-detail-bento">
        <div className="record-detail-image-wrap home-card">
          <img
            src={record.image_url || 'https://picsum.photos/id/100/400/400'}
            alt="识别图片"
            className="record-detail-image"
            onError={(e) => {
              e.target.src = 'https://picsum.photos/id/100/400/400';
            }}
          />
        </div>

        <div className={`record-detail-result result-card ${typeStyle.className}`}>
          <div className="record-detail-result-main">
            {typeStyle.svg && (
              <img
                src={typeStyle.svg}
                alt={majorName}
                className="record-detail-type-icon"
              />
            )}
            <div className="record-detail-result-info">
              <h2 className="record-detail-category">
                {getCategoryName()}
                {record.is_corrected && (
                  <span className="correction-badge">已人工修正</span>
                )}
              </h2>
              {record.is_corrected && record.predicted_category?.name && (
                <p className="record-detail-original-prediction">
                  原预测：{record.predicted_category.name}
                </p>
              )}
              <p className="record-detail-major">{majorName}</p>
              <div className="record-detail-confidence">
                <div className="confidence-bar">
                  <div
                    className="confidence-fill"
                    style={{ width: `${confidencePct}%` }}
                  />
                </div>
                <span className="record-detail-confidence-label">
                  置信度 {confidencePct}%
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="record-detail-meta-stack">
          <div className="record-meta-card home-card">
            <div className="record-meta-row">
              <span className="meta-label">模型</span>
              <span className="meta-value">{record.model_name || '-'}</span>
            </div>
            <div className="record-meta-row">
              <span className="meta-label">推理耗时</span>
              <span className="meta-value">
                {record.inference_ms != null ? `${record.inference_ms} ms` : '-'}
              </span>
            </div>
          </div>
          <div className="record-meta-card home-card">
            <div className="record-meta-row">
              <span className="meta-label">来源</span>
              <span className="meta-value">
                {SOURCE_LABELS[record.source] || record.source || '-'}
              </span>
            </div>
            <div className="record-meta-row">
              <span className="meta-label">识别时间</span>
              <span className="meta-value">{formatDate(record.created_at)}</span>
            </div>
          </div>
        </div>

        {top3.length > 0 && (
          <div className="record-detail-top3 home-card">
            <h3 className="record-detail-top3-title">Top-3 预测</h3>
            <div className="record-detail-top3-list">
              {top3.map((item, index) => (
                <div key={index} className="record-detail-top3-item">
                  <span className="record-detail-top3-rank">#{index + 1}</span>
                  <div className="record-detail-top3-info">
                    <span className="record-detail-top3-name">
                      {item.class || item.name}
                    </span>
                    <span className="record-detail-top3-code">{item.code}</span>
                  </div>
                  <span className="record-detail-top3-pct">
                    {((item.confidence || 0) * 100).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {disposalTip && (
        <div className="record-detail-tip home-card">
          <h4 className="record-detail-tip-title">投放提示</h4>
          <p className="record-detail-tip-text">{disposalTip}</p>
        </div>
      )}

      {correctionSuccess && (
        <div className="alert alert-success">{correctionSuccess}</div>
      )}

      <div className="record-detail-actions">
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            setCorrectionSuccess('');
            setCorrectionOpen(true);
          }}
        >
          分类不对？
        </button>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>
          再次识别
        </button>
        <Link to="/history" className="btn btn-outline">返回列表</Link>
        <button
          type="button"
          className="btn btn-outline record-detail-delete"
          disabled={deleting}
          onClick={() => setShowDeleteConfirm(true)}
        >
          删除记录
        </button>
      </div>

      <ConfirmDialog
        open={showDeleteConfirm}
        title="删除记录"
        message="确定删除这条识别记录吗？删除后不可恢复。"
        confirmLabel="删除"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => !deleting && setShowDeleteConfirm(false)}
      />

      <CategoryCorrection
        open={correctionOpen}
        recordId={record.id}
        onSuccess={handleCorrectionSuccess}
        onCancel={() => setCorrectionOpen(false)}
      />
    </div>
  );
}

export default RecordDetail;
