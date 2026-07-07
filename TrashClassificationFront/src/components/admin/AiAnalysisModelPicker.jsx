import React, { useCallback, useEffect, useState } from 'react';
import apiService from '../../services/api';
import { formatAiError } from '../../utils/aiErrors';

/**
 * 管理端 AI 分析引擎选择（DeepSeek / Qwen 等）
 */
function AiAnalysisModelPicker({ compact = false, onSwitch }) {
  const [presets, setPresets] = useState([]);
  const [activeId, setActiveId] = useState('');
  const [activeModel, setActiveModel] = useState('');
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');

  const loadModels = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.getAnalysisModels();
      const data = res.data || {};
      setPresets(data.presets || []);
      setActiveId(data.active_model_id || '');
      setActiveModel(data.active_model || data.active_model_id || '');
    } catch (err) {
      setError(err.message || '加载分析模型失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const handleSwitch = async (preset) => {
    if (switching || preset.id === activeId) return;
    if (!preset.installed) {
      setError(`模型未安装，请先执行：ollama pull ${preset.resolved_model || preset.model}`);
      return;
    }
    setSwitching(true);
    setError('');
    try {
      const res = await apiService.switchAnalysisModel(preset.id);
      const data = res.data || {};
      setActiveId(data.active_model_id || preset.id);
      setActiveModel(data.active_model || preset.model);
      setPresets((prev) =>
        prev.map((p) => ({
          ...p,
          is_active: p.id === preset.id,
        }))
      );
      onSwitch?.(data);
    } catch (err) {
      setError(formatAiError(err));
    } finally {
      setSwitching(false);
    }
  };

  if (loading) {
    return <p className="ai-model-picker-loading">加载分析模型…</p>;
  }

  if (!presets.length) {
    return null;
  }

  return (
    <div className={`ai-model-picker ${compact ? 'ai-model-picker--compact' : ''}`}>
      <div className="ai-model-picker-head">
        <span className="ai-model-picker-label">分析引擎</span>
        {activeModel && (
          <span className="ai-model-picker-current" title="当前 Ollama 模型">
            {activeModel}
          </span>
        )}
      </div>
      <div className="ai-model-picker-options" role="radiogroup" aria-label="选择 AI 分析模型">
        {presets.map((preset) => {
          const isActive = preset.id === activeId || preset.is_active;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              disabled={switching}
              className={`ai-model-option ${isActive ? 'ai-model-option--active' : ''} ${!preset.installed ? 'ai-model-option--missing' : ''}`}
              onClick={() => handleSwitch(preset)}
              title={preset.description || preset.label}
            >
              <span className="ai-model-option-label">{preset.label}</span>
              <span className="ai-model-option-meta">
                {preset.resolved_model || preset.model}
                {!preset.installed && ' · 未安装'}
              </span>
            </button>
          );
        })}
      </div>
      {switching && <p className="ai-model-picker-hint">正在切换模型…</p>}
      {error && <p className="ai-model-picker-error">{error}</p>}
    </div>
  );
}

export default AiAnalysisModelPicker;
