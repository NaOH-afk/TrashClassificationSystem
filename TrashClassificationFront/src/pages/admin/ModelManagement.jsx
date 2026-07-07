import React, { useState, useEffect, useRef } from 'react';
import AdminLayout from '../../components/AdminLayout';
import ConfusionCornerHeader from '../../components/ConfusionCornerHeader';
import { AiInsightPanel, AiLoadingBlock } from '../../components/admin/AiInsightPanel';
import AiAnalysisModelPicker from '../../components/admin/AiAnalysisModelPicker';
import apiService from '../../services/api';
import { formatAiError } from '../../utils/aiErrors';

function formatAcc(value) {
  return value != null ? `${(value * 100).toFixed(1)}%` : '—';
}

function modelNameById(models, id) {
  const m = models.find((x) => x.id === id || String(x.id) === String(id));
  return m?.name || `模型 #${id}`;
}

function ModelMetrics({ train_acc, val_acc, test_acc }) {
  return (
    <span className="model-metrics">
      <span className="sample-split-num sample-split-num--train">{formatAcc(train_acc)}</span>
      <span className="sample-split-sep"> / </span>
      <span className="sample-split-num sample-split-num--val">{formatAcc(val_acc)}</span>
      <span className="sample-split-sep"> / </span>
      <span className="sample-split-num sample-split-num--test">{formatAcc(test_acc)}</span>
    </span>
  );
}

function ModelManagement() {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [evaluation, setEvaluation] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [aiMeta, setAiMeta] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [compareOpen, setCompareOpen] = useState(false);
  const aiInsightRef = useRef(null);
  const [compareIds, setCompareIds] = useState({ a: '', b: '' });

  useEffect(() => {
    loadModels();
  }, []);

  const loadModels = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.getAdminModels({ pageSize: 50 });
      const data = res.data;
      setModels(data?.results || (Array.isArray(data) ? data : []));
    } catch (err) {
      setError(err.message || '加载模型失败');
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async (id) => {
    try {
      await apiService.activateModel(id);
      loadModels();
    } catch (err) {
      setError(err.message || '启用失败');
    }
  };

  const viewEvaluation = async (id) => {
    try {
      const res = await apiService.getModelEvaluation(id);
      setEvaluation(res.data);
    } catch (err) {
      setError(err.message || '加载评估失败');
    }
  };

  const clearAiInsight = () => {
    setAiResult(null);
    setAiMeta(null);
    setAiError('');
  };

  const runModelAi = async (modelId, compareModelId = null) => {
    if (aiLoading) return;
    setCompareOpen(false);
    setAiLoading(true);
    setAiError('');
    setAiResult(null);
    setAiMeta({ modelId, compareModelId });
    try {
      const res = await apiService.postModelAiInsights({
        modelId,
        compareModelId,
      });
      setAiResult(res.data);
      requestAnimationFrame(() => {
        aiInsightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (err) {
      setAiError(formatAiError(err));
      setAiMeta(null);
    } finally {
      setAiLoading(false);
    }
  };

  const openCompare = () => {
    if (compareOpen) {
      setCompareOpen(false);
      return;
    }
    const active = models.find((m) => m.is_active);
    const other = models.find((m) => !m.is_active);
    setCompareIds({
      a: active?.id ? String(active.id) : models[0]?.id ? String(models[0].id) : '',
      b: other?.id ? String(other.id) : models[1]?.id ? String(models[1].id) : '',
    });
    setCompareOpen(true);
  };

  const aiMode = aiResult?.mode || (aiMeta?.compareModelId ? 'compare' : 'single');
  const aiSubjectLabel = aiMeta
    ? aiMeta.compareModelId
      ? `对比：${modelNameById(models, aiMeta.modelId)}（A）与 ${modelNameById(models, aiMeta.compareModelId)}（B）`
      : `分析对象：${modelNameById(models, aiMeta.modelId)}`
    : null;

  const submitCompare = (e) => {
    e.preventDefault();
    const a = Number(compareIds.a);
    const b = Number(compareIds.b);
    if (!a || !b) {
      setAiError('请选择两个模型');
      return;
    }
    if (a === b) {
      setAiError('请选择两个不同的模型');
      return;
    }
    runModelAi(a, b);
  };

  const headerActions = models.length >= 2 ? (
    <button
      type="button"
      className="btn btn-outline"
      disabled={aiLoading}
      onClick={openCompare}
    >
      {compareOpen ? '收起对比' : '对比模型'}
    </button>
  ) : null;

  return (
    <AdminLayout title="模型管理" headerAction={headerActions}>
      <div className="model-management-page">
        <div className="dashboard-ai-bar">
          <div className="dashboard-ai-bar-left">
            <h2 className="dashboard-ai-bar-title">AI 模型分析</h2>
            <p className="dashboard-ai-bar-desc">
              基于训练/验证/测试准确率与混淆矩阵，生成单模型解读或双模型对比结论
            </p>
            <AiAnalysisModelPicker
              compact
              onSwitch={() => {
                setAiError('');
                clearAiInsight();
              }}
            />
            {aiSubjectLabel && <p className="model-ai-subject">{aiSubjectLabel}</p>}
          </div>
          <div className="dashboard-ai-bar-actions">
            {aiResult && (
              <button type="button" className="btn btn-outline" disabled={aiLoading} onClick={clearAiInsight}>
                清空结论
              </button>
            )}
            <button
              type="button"
              className={`btn btn-outline ${compareOpen ? 'btn-outline--active' : ''}`}
              disabled={models.length < 2 || aiLoading}
              onClick={openCompare}
            >
              {compareOpen ? '收起对比' : '选择对比模型'}
            </button>
          </div>
        </div>

        {compareOpen && (
          <div className="dashboard-chart-card model-compare-card">
            <h3 className="model-compare-card-title">两模型 AI 对比</h3>
            <form onSubmit={submitCompare} className="model-compare-form">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">模型 A</label>
                  <select
                    className="input"
                    value={compareIds.a}
                    onChange={(e) => setCompareIds({ ...compareIds, a: e.target.value })}
                    required
                  >
                    <option value="">请选择</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">模型 B</label>
                  <select
                    className="input"
                    value={compareIds.b}
                    onChange={(e) => setCompareIds({ ...compareIds, b: e.target.value })}
                    required
                  >
                    <option value="">请选择</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="help-note">分析可能需要 30 秒～5 分钟，请勿重复提交</p>
              <div className="model-compare-form-actions">
                <button type="button" className="btn btn-outline" disabled={aiLoading} onClick={() => setCompareOpen(false)}>
                  取消
                </button>
                <button type="submit" className="btn btn-primary" disabled={aiLoading}>
                  {aiLoading ? '分析中…' : '开始对比'}
                </button>
              </div>
            </form>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}
        {aiError && <div className="alert alert-error">{aiError}</div>}

        <div ref={aiInsightRef} className="model-ai-insight-anchor">
          {aiLoading && (
            <div className="dashboard-chart-card ai-insight-card">
              <AiLoadingBlock message="AI 模型分析中，可能需要 30 秒～5 分钟，请稍候…" />
            </div>
          )}
          {!aiLoading && aiResult?.analysis && (
            <div className="dashboard-chart-card ai-insight-card">
              <AiInsightPanel
                analysis={aiResult.analysis}
                mode={aiMode}
                modelUsed={aiResult.model_used}
              />
            </div>
          )}
        </div>

      {loading ? (
        <div className="loading admin-table-loading">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="admin-table-meta">
            <span>共 {models.length} 条</span>
          </div>

          <div className="category-table-container admin-table-scroll">
            <table className="category-table admin-data-table model-table">
              <thead>
                <tr>
                  <th className="model-col-name">名称</th>
                  <th className="model-col-path">路径</th>
                  <th className="model-col-metrics">训练/验证/测试</th>
                  <th className="model-col-status">状态</th>
                  <th className="model-col-actions">操作</th>
                </tr>
              </thead>
              <tbody>
                {models.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="admin-table-empty">
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  models.map((m) => (
                    <tr key={m.id}>
                      <td className="model-col-name">
                        <span className="admin-cell-name">{m.name}</span>
                      </td>
                      <td className="model-col-path">
                        <span className="sample-path-cell" title={m.file_path}>
                          {m.file_path}
                        </span>
                      </td>
                      <td className="model-col-metrics">
                        <ModelMetrics
                          train_acc={m.train_acc}
                          val_acc={m.val_acc}
                          test_acc={m.test_acc}
                        />
                      </td>
                      <td className="model-col-status">
                        <span className={`status-badge ${m.is_active ? 'active' : 'inactive'}`}>
                          {m.is_active ? '启用中' : '未启用'}
                        </span>
                      </td>
                      <td className="model-col-actions">
                        <div className="action-buttons action-buttons--spaced">
                          <button
                            type="button"
                            className="btn btn-sm admin-btn-edit-outline"
                            disabled={aiLoading}
                            onClick={() => runModelAi(m.id)}
                          >
                            AI 分析
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm admin-btn-edit-outline"
                            onClick={() => viewEvaluation(m.id)}
                          >
                            评估
                          </button>
                          {!m.is_active && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => handleActivate(m.id)}
                            >
                              启用
                            </button>
                          )}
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
      </div>

      {evaluation && (
        <div className="modal-overlay" onClick={() => setEvaluation(null)}>
          <div className="modal modal-wide modal-evaluation" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="evaluation-modal-title">评估报告 · {evaluation.model_name}</h2>
              <button type="button" className="modal-close" onClick={() => setEvaluation(null)}>
                ×
              </button>
            </div>
            <div className="modal-body modal-evaluation-body">
              {evaluation.evaluation ? (
                <>
                  {evaluation.evaluation.report_json?.accuracy != null && (
                    <div className="evaluation-accuracy-card">
                      <span className="evaluation-accuracy-value">
                        {(evaluation.evaluation.report_json.accuracy * 100).toFixed(2)}%
                      </span>
                      <span className="evaluation-accuracy-label">准确率</span>
                    </div>
                  )}
                  <ConfusionTable data={evaluation.evaluation.confusion_matrix} />
                </>
              ) : (
                <p className="empty-text">暂无评估记录</p>
              )}
            </div>
            <div className="modal-footer modal-evaluation-footer">
              <button type="button" className="btn btn-primary" onClick={() => setEvaluation(null)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

function ConfusionTable({ data }) {
  if (!data?.labels?.length || !data?.matrix?.length) {
    return <p className="help-note">无混淆矩阵数据</p>;
  }
  return (
    <div className="confusion-wrap">
      <table className="confusion-table">
        <thead>
          <tr>
            <ConfusionCornerHeader />
            {data.labels.map((l, i) => (
              <th key={i} scope="col">
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.matrix.map((row, i) => (
            <tr key={i}>
              <th scope="row">{data.labels[i]}</th>
              {row.map((val, j) => {
                const isCorrect = i === j;
                return (
                  <td
                    key={j}
                    className={`confusion-cell ${isCorrect ? 'confusion-cell--correct' : 'confusion-cell--incorrect'}`}
                    title={`${data.labels[i]} → ${data.labels[j]}: ${val}`}
                  >
                    {val}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ModelManagement;
