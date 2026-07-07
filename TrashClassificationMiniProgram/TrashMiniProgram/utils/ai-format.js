const LEVEL_LABEL = {
  low: '偏低',
  medium: '中等',
  high: '良好',
};

const LEVEL_CLASS = {
  low: 'ai-level--low',
  medium: 'ai-level--mid',
  high: 'ai-level--high',
};

const CONF_LABEL = {
  high: '高',
  medium: '中',
  low: '低',
};

function formatLevelSection(title, block) {
  if (!block || typeof block !== 'object') return null;
  const level = block.level || '';
  return {
    title,
    level,
    levelLabel: LEVEL_LABEL[level] || level || '-',
    levelClass: LEVEL_CLASS[level] || 'ai-level--mid',
    score: block.score != null ? String(block.score) : '',
    summary: block.summary || '',
    reasons: Array.isArray(block.reasons) ? block.reasons : [],
  };
}

function normalizeDashboardAiView(payload) {
  const analysis = (payload && payload.analysis) || payload || {};
  const sections = [
    formatLevelSection('数据可靠性', analysis.reliability),
    formatLevelSection('数据量充分性', analysis.data_sufficiency),
    formatLevelSection('结论可解释性', analysis.interpretability),
  ].filter(Boolean);

  const patterns = (analysis.patterns || []).map((p, i) => ({
    key: `p-${i}`,
    title: p.title || `规律 ${i + 1}`,
    detail: p.detail || '',
  }));

  const correlations = (analysis.correlations || []).map((c, i) => ({
    key: `c-${i}`,
    metrics: Array.isArray(c.metrics) ? c.metrics.join(' · ') : c.metrics || '',
    detail: c.detail || '',
  }));

  return {
    mode: 'dashboard',
    title: '仪表盘 AI 解读',
    modelUsed: (payload && payload.model_used) || '',
    sections,
    patterns,
    correlations,
    listBlocks: [],
    conclusions: analysis.conclusions || [],
    recommendations: analysis.recommendations || [],
    hasContent:
      sections.length > 0 ||
      patterns.length > 0 ||
      correlations.length > 0 ||
      (analysis.conclusions && analysis.conclusions.length) ||
      (analysis.recommendations && analysis.recommendations.length),
  };
}

function mapCategoryItems(items) {
  return (items || []).map((item, i) => ({
    key: `cat-${i}`,
    category: item.category || item.name || '-',
    reason: item.reason || '',
    confidence: CONF_LABEL[item.confidence] || item.confidence || '',
  }));
}

function normalizeSingleModelAiView(payload) {
  const analysis = (payload && payload.analysis) || {};
  const m = analysis.model || {};
  const metrics = m.metrics_comment || {};

  const listBlocks = [];
  if (m.overall_assessment) {
    listBlocks.push({ key: 'overall', title: '总体评价', lines: [m.overall_assessment] });
  }
  const suitable = mapCategoryItems(m.suitable_for);
  const weak = mapCategoryItems(m.weak_at);
  if (suitable.length) {
    listBlocks.push({
      key: 'suitable',
      title: '擅长类别',
      items: suitable,
    });
  }
  if (weak.length) {
    listBlocks.push({
      key: 'weak',
      title: '薄弱类别',
      items: weak,
    });
  }
  const metricLines = [];
  if (metrics.train_acc) metricLines.push(`训练集：${metrics.train_acc}`);
  if (metrics.val_acc) metricLines.push(`验证集：${metrics.val_acc}`);
  if (metrics.test_acc) metricLines.push(`测试集：${metrics.test_acc}`);
  if (metrics.overfit_risk) {
    metricLines.push(`过拟合风险：${metrics.overfit_risk}`);
  }
  if (metricLines.length) {
    listBlocks.push({ key: 'metrics', title: '指标解读', lines: metricLines });
  }

  return {
    mode: 'single',
    title: m.name ? `模型分析 · ${m.name}` : '单模型 AI 分析',
    modelUsed: (payload && payload.model_used) || '',
    sections: [],
    patterns: [],
    correlations: [],
    listBlocks,
    conclusions: analysis.conclusions || [],
    recommendations: analysis.recommendations || [],
    hasContent: listBlocks.length > 0 || (analysis.conclusions && analysis.conclusions.length),
  };
}

function normalizeCompareModelAiView(payload) {
  const analysis = (payload && payload.analysis) || {};
  const comp = analysis.comparison || {};
  const listBlocks = [];

  if (comp.summary) {
    listBlocks.push({ key: 'summary', title: '对比总结', lines: [comp.summary] });
  }
  if (comp.overall_winner) {
    const winnerMap = {
      model_a: '模型 A 更优',
      model_b: '模型 B 更优',
      tie: '两者相当',
    };
    listBlocks.push({
      key: 'winner',
      title: '综合推荐',
      lines: [winnerMap[comp.overall_winner] || comp.overall_winner],
    });
  }

  ['model_a', 'model_b'].forEach((key, idx) => {
    const m = analysis[key];
    if (!m) return;
    const label = m.name || (idx === 0 ? '模型 A' : '模型 B');
    const lines = [];
    if (m.strengths && m.strengths.length) lines.push(`优势：${m.strengths.join('；')}`);
    if (m.weaknesses && m.weaknesses.length) lines.push(`不足：${m.weaknesses.join('；')}`);
    if (m.best_for && m.best_for.length) lines.push(`更适合：${m.best_for.join('；')}`);
    if (lines.length) {
      listBlocks.push({ key, title: label, lines });
    }
  });

  const scenarios = (comp.by_scenario || []).map((s, i) => ({
    key: `sc-${i}`,
    title: s.scenario || `场景 ${i + 1}`,
    detail: `${s.preferred_model === 'model_a' ? '推荐模型 A' : s.preferred_model === 'model_b' ? '推荐模型 B' : '待定'}：${s.reason || ''}`,
  }));

  return {
    mode: 'compare',
    title: '双模型对比分析',
    modelUsed: (payload && payload.model_used) || '',
    sections: [],
    patterns: scenarios,
    correlations: [],
    listBlocks,
    conclusions: analysis.conclusions || [],
    recommendations: analysis.recommendations || [],
    hasContent: listBlocks.length > 0 || scenarios.length > 0,
  };
}

function normalizeAiInsightsPayload(payload) {
  if (!payload) {
    return { mode: 'empty', title: 'AI 分析', hasContent: false, sections: [], listBlocks: [], patterns: [], correlations: [], conclusions: [], recommendations: [] };
  }
  const mode = payload.mode || (payload.analysis && payload.analysis.mode);
  if (mode === 'compare') return normalizeCompareModelAiView(payload);
  if (mode === 'single') return normalizeSingleModelAiView(payload);
  if (payload.analysis && payload.analysis.model) {
    return normalizeSingleModelAiView(payload);
  }
  if (payload.analysis && (payload.analysis.reliability || payload.analysis.conclusions)) {
    return normalizeDashboardAiView(payload);
  }
  if (payload.analysis && (payload.analysis.model_a || payload.analysis.comparison)) {
    return normalizeCompareModelAiView(payload);
  }
  return normalizeDashboardAiView(payload);
}

function normalizeAnalysisPresets(data) {
  const presets = (data && data.presets) || [];
  const activeId = (data && data.active_model_id) || '';
  return presets.map((p) => ({
    id: p.id,
    label: p.label || p.id,
    model: p.model || '',
    active: p.is_active === true || p.id === activeId,
  }));
}

function formatAiStatusLine(status) {
  if (!status) return { online: false, text: 'AI 状态未知' };
  const online = !!(status.reachable && status.model_available);
  let text = online ? 'Ollama 已就绪' : 'Ollama 未就绪';
  if (status.hint && !online) text = status.hint;
  return { online, text };
}

function getActivePresetLabel(presets) {
  const active = (presets || []).find((p) => p.active);
  if (!active) return '当前模型';
  return active.label || active.model || active.id;
}

function buildAiLoadingHint(presets) {
  const label = getActivePresetLabel(presets);
  return `当前使用「${label}」，约需 30～180 秒，可点击右上角关闭`;
}

function getAiEmptyView() {
  return null;
}

function getAiErrorMessage(err, fallback) {
  if (!err) return fallback || 'AI 分析失败';
  if (err.isOllama || err.status === 503) {
    return err.message || '本地 AI 服务未启动，请先运行 ollama serve 并拉取模型';
  }
  if (err.message) return err.message;
  return fallback || 'AI 分析失败';
}

module.exports = {
  normalizeAiInsightsPayload,
  normalizeAnalysisPresets,
  formatAiStatusLine,
  getActivePresetLabel,
  buildAiLoadingHint,
  getAiEmptyView,
  getAiErrorMessage,
};
