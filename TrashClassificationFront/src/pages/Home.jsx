import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../App';
import TipsBento from '../components/TipsBento';
import CategoryCorrection from '../components/CategoryCorrection';
import apiService from '../services/api';
import { getWasteType } from '../constants/wasteTypes';
import {
  getDisposalTipFromRecord,
  getEffectiveCategoryName,
  getEffectiveMajorClassName,
  mapRecordToDisplayResult,
} from '../utils/recordHelpers';

const MAX_FILE_SIZE = 5 * 1024 * 1024;

function Home() {
  const { user } = useAuth();
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dragover, setDragover] = useState(false);
  const [recentRecords, setRecentRecords] = useState([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionSuccess, setCorrectionSuccess] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user) {
      loadRecentRecords();
    } else {
      setRecentRecords([]);
    }
  }, [user]);

  const loadRecentRecords = async () => {
    setRecentLoading(true);
    try {
      const data = await apiService.getRecords({ page: 1, pageSize: 3 });
      setRecentRecords(data.data?.results || []);
    } catch {
      setRecentRecords([]);
    } finally {
      setRecentLoading(false);
    }
  };

  const handleFileSelect = (file) => {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('请上传 JPG、PNG 等图片格式');
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      setError('仅支持 JPG、PNG 格式，请重新选择');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError('图片大小不能超过 5MB');
      return;
    }

    setImage(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setResultModalOpen(false);
    setError('');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragover(false);
    const file = e.dataTransfer.files[0];
    handleFileSelect(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setDragover(true);
  };

  const handleDragLeave = () => {
    setDragover(false);
  };

  const handleInputChange = (e) => {
    const file = e.target.files[0];
    handleFileSelect(file);
    e.target.value = '';
  };

  const handleRecognize = async () => {
    if (!image) return;

    setLoading(true);
    setError('');

    try {
      const data = await apiService.recognizeImage(image);
      setResult(data.data);
      setResultModalOpen(true);
      if (user) {
        loadRecentRecords();
      }
    } catch (err) {
      setError(err.message || '识别失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setImage(null);
    setPreview(null);
    setResult(null);
    setResultModalOpen(false);
    setError('');
  };

  const closeResultModal = () => {
    setResultModalOpen(false);
  };

  const getWasteTypeStyle = (majorClass) => {
    return getWasteType(majorClass);
  };

  const getDisposalTip = (res) => getDisposalTipFromRecord(res);

  const getRecordId = (res) => res?.record_id ?? res?.id;

  const handleCorrectionSuccess = (updatedRecord) => {
    setResult(mapRecordToDisplayResult(updatedRecord));
    setCorrectionOpen(false);
    setCorrectionSuccess('分类已更新');
    if (user) {
      loadRecentRecords();
    }
  };

  const renderUploadPanel = () => (
    <div className="home-upload-card">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleInputChange}
        accept="image/jpeg,image/png,image/jpg"
        style={{ display: 'none' }}
      />

      <div
        className={`upload-area upload-area--hero ${dragover ? 'dragover' : ''} ${preview ? 'has-preview' : ''} ${loading ? 'uploading' : ''}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        {loading ? (
          <div className="upload-status upload-status--loading">
            <div className="spinner"></div>
            <p className="upload-text">正在识别中，请稍候...</p>
          </div>
        ) : preview ? (
          <div className="upload-status upload-status--success">
            <img src={preview} alt="预览" className="upload-preview-thumb" />
            <p className="upload-text">图片已就绪</p>
          </div>
        ) : (
          <>
            <div className="upload-icon upload-icon--float">
              <img src="../img/图片上传.png" alt="" />
            </div>
            <p className="upload-text">拖拽图片到此处</p>
          </>
        )}
        <p className="upload-hint">支持 JPG、PNG，单张不超过 5MB</p>
      </div>

      {error && <div className="alert alert-error upload-alert">{error}</div>}

      {!preview ? (
        <div className="upload-actions upload-actions--single">
          <button
            type="button"
            className="btn btn-primary upload-action-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
          >
            选择图片
          </button>
        </div>
      ) : (
        <div className="upload-actions upload-actions--preview">
          {result ? (
            <button
              type="button"
              className="btn btn-primary upload-action-btn"
              onClick={() => setResultModalOpen(true)}
            >
              查看结果
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRecognize}
              className="btn btn-primary upload-action-btn"
              disabled={loading}
            >
              {loading ? '识别中...' : '开始识别'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline upload-action-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
          >
            更换图片
          </button>
        </div>
      )}
    </div>
  );

  const renderRecentPanel = () => {
    if (!user) {
      return (
        <div className="home-recent-card home-card">
          <div className="inline-section-header">
            <div className="inline-section-title">
              {/* <span className="inline-section-icon" aria-hidden="true">⚡</span> */}
              <span className="inline-section-label">快捷入口</span>
            </div>
          </div>
          <div className="home-quick-links">
            <Link to="/search" className="home-quick-link">
              {/* <span className="home-quick-link-icon">🔍</span> */}
              <span>分类查询</span>
            </Link>
            <Link to="/login" className="home-quick-link">
              {/* <span className="home-quick-link-icon">📋</span> */}
              <span>登录保存历史</span>
            </Link>
            <Link to="/register" className="home-quick-link">
              {/* <span className="home-quick-link-icon">✨</span> */}
              <span>注册新账号</span>
            </Link>
          </div>
          <p className="home-quick-hint">登录后可在此查看最近识别记录</p>
        </div>
      );
    }

    return (
      <div className="home-recent-card home-card">
        <div className="inline-section-header">
          <div className="inline-section-title">
            <span className="inline-section-icon" aria-hidden="true">🕐</span>
            <span className="inline-section-label">最近识别</span>
          </div>
          <Link to="/history" className="recent-more">查看全部 ›</Link>
        </div>
        {recentLoading ? (
          <div className="loading recent-loading">
            <div className="spinner"></div>
          </div>
        ) : recentRecords.length > 0 ? (
          <div className="recent-grid recent-grid--panel">
            {recentRecords.slice(0, 3).map((record) => {
              const majorName = getEffectiveMajorClassName(record);
              const typeStyle = getWasteType(majorName);
              const confidence = ((record.confidence || 0) * 100).toFixed(0);
              const categoryName = getEffectiveCategoryName(record);
              return (
                <Link
                  key={record.id}
                  to={`/history/${record.id}`}
                  className="recent-card"
                  style={{ '--recent-accent': typeStyle.color }}
                >
                  <img
                    src={record.image_url || 'https://picsum.photos/id/100/80/80'}
                    alt=""
                    className="recent-card-thumb"
                    onError={(e) => { e.target.src = 'https://picsum.photos/id/100/80/80'; }}
                  />
                  <div className="recent-card-body">
                    <span className="recent-card-name">
                      {categoryName}
                      {record.is_corrected && (
                        <span className="correction-badge correction-badge--inline">已修正</span>
                      )}
                    </span>
                    <span
                      className="waste-tag"
                      style={{
                        color: typeStyle.color,
                        backgroundColor: `${typeStyle.color}14`,
                        borderColor: `${typeStyle.color}40`,
                      }}
                    >
                      {majorName} · {confidence}%
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="recent-empty">暂无记录，上传图片开始第一次识别吧</p>
        )}
      </div>
    );
  };

  return (
    <div className="home-page">
      <section className="home-hero-panel">
        <div className="home-hero-left">
          <h1 className="hero-title">智能垃圾分类识别</h1>
          <p className="hero-subtitle">上传垃圾图片，智能识别垃圾分类</p>
          {!user && (
            <p className="hero-guest-hint">
              未登录也可识别与查询；
              <Link to="/login">登录</Link>
              后可保存识别历史
            </p>
          )}
          <div className="hero-features">
            <div className="feature-item">
              <span className="feature-icon">
                <img src="../img/照相机.png" alt="" />
              </span>
              <span className="feature-text">本地上传</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon">
                <img src="../img/人工智能.png" alt="" />
              </span>
              <span className="feature-text">智能识别</span>
            </div>
            <div className="feature-item">
              <span className="feature-icon">
                <img src="../img/分类.png" alt="" />
              </span>
              <span className="feature-text">准确分类</span>
            </div>
          </div>
        </div>
        <div className="home-hero-right">
          {renderUploadPanel()}
        </div>
      </section>

      <section className="home-secondary-panel">
        <div className="home-secondary-left">
          <TipsBento />
        </div>
        <div className="home-secondary-right">
          {renderRecentPanel()}
        </div>
      </section>

      {result && resultModalOpen && (() => {
        const disposalTip = getDisposalTip(result);
        const top3 = result.top3 || [];
        const typeStyle = getWasteTypeStyle(result.major_class);
        const recordId = getRecordId(result);
        return (
          <div
            className="modal-overlay recognition-result-overlay"
            onClick={closeResultModal}
            role="presentation"
          >
            <div
              className="recognition-result-modal"
              style={{ '--result-accent': typeStyle.color, '--result-tint': typeStyle.bgTint }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="recognition-result-title"
            >
              <div className="recognition-result-accent" aria-hidden="true" />

              <div className="recognition-result-header">
                <h2 id="recognition-result-title" className="recognition-result-title">
                  识别结果
                </h2>
                <button
                  type="button"
                  className="modal-close recognition-result-close"
                  onClick={closeResultModal}
                  aria-label="关闭"
                >
                  ×
                </button>
              </div>

              <div className="recognition-result-body">
                <div className="recognition-result-layout">
                  {preview && (
                    <div className="recognition-result-preview">
                      <img src={preview} alt="识别图片" />
                    </div>
                  )}

                  <div className="recognition-result-content">
                    <div className="recognition-result-hero">
                      <div
                        className="recognition-result-hero-icon"
                        style={{ backgroundColor: typeStyle.bgTint }}
                      >
                        <img src={typeStyle.svg} alt="" />
                      </div>
                      <div className="recognition-result-hero-main">
                        <p className="recognition-result-label">识别为</p>
                        <h3 className="recognition-result-fine">
                          {result.fine_class}
                          {result.is_corrected && (
                            <span className="correction-badge">已人工修正</span>
                          )}
                        </h3>
                        {result.is_corrected && result.predicted_category?.name && (
                          <p className="recognition-result-original">
                            原预测：{result.predicted_category.name}
                          </p>
                        )}
                        <span
                          className="recognition-result-major"
                          style={{
                            color: '#fff',
                            backgroundColor: typeStyle.color,
                            borderColor: typeStyle.color,
                          }}
                        >
                          {result.major_class}
                        </span>
                      </div>
                      <div className="recognition-result-confidence-block">
                        <span className="recognition-result-confidence-value">
                          {(result.confidence * 100).toFixed(1)}%
                        </span>
                        <span className="recognition-result-confidence-label">置信度</span>
                        <div className="recognition-result-confidence-bar">
                          <div
                            className="recognition-result-confidence-fill"
                            style={{
                              width: `${result.confidence * 100}%`,
                              backgroundColor: typeStyle.color,
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div
                      className={`recognition-result-details${
                        top3.length > 0 && disposalTip ? '' : ' recognition-result-details--single'
                      }`}
                    >
                      {top3.length > 0 && (
                        <div className="recognition-result-top3">
                          <p className="recognition-result-top3-title">Top-3 预测</p>
                          <div className="recognition-result-top3-list">
                            {top3.map((item, index) => (
                              <div
                                key={index}
                                className={`recognition-result-top3-item${
                                  index === 0 ? ' recognition-result-top3-item--primary' : ''
                                }`}
                              >
                                <span className="recognition-result-top3-rank">#{index + 1}</span>
                                <div className="recognition-result-top3-info">
                                  <div className="recognition-result-top3-name">{item.class}</div>
                                  <div className="recognition-result-top3-code">{item.code}</div>
                                </div>
                                <span className="recognition-result-top3-pct">
                                  {(item.confidence * 100).toFixed(1)}%
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {disposalTip && (
                        <div className="recognition-result-tip">
                          <h4 className="recognition-result-tip-title">投放提示</h4>
                          <p>{disposalTip}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {correctionSuccess && (
                <div className="alert alert-success recognition-result-success">{correctionSuccess}</div>
              )}

              <div className="recognition-result-footer">
                {user && recordId ? (
                  <button
                    type="button"
                    className="btn btn-outline recognition-result-correct-btn"
                    onClick={() => {
                      setCorrectionSuccess('');
                      setCorrectionOpen(true);
                    }}
                  >
                    分类不对？
                  </button>
                ) : !user ? (
                  <Link to="/login" className="btn btn-outline recognition-result-correct-btn">
                    登录后修正分类
                  </Link>
                ) : null}
                <button type="button" className="btn btn-outline" onClick={closeResultModal}>
                  关闭
                </button>
                <button type="button" className="btn btn-primary" onClick={handleReset}>
                  重新上传
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {user && result && (
        <CategoryCorrection
          open={correctionOpen}
          recordId={getRecordId(result)}
          onSuccess={handleCorrectionSuccess}
          onCancel={() => setCorrectionOpen(false)}
        />
      )}
    </div>
  );
}

export default Home;
