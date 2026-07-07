import React, { useState, useEffect, useMemo, useCallback } from 'react';
import AdminLayout from '../../components/AdminLayout';
import ConfusionCornerHeader from '../../components/ConfusionCornerHeader';
import { AiInsightPanel, AiLoadingBlock } from '../../components/admin/AiInsightPanel';
import AiAnalysisModelPicker from '../../components/admin/AiAnalysisModelPicker';
import apiService from '../../services/api';
import { formatAiError } from '../../utils/aiErrors';

const WASTE_COLORS = {
  可回收垃圾: '#2196F3',
  厨余垃圾: '#4CAF50',
  有害垃圾: '#F44336',
  其他垃圾: '#9E9E9E',
  测试类型: '#BDBDBD',
  测试大类: '#FF9800',
};

const RANGE_LABELS = {
  '7d': '近7天',
  '30d': '近30天',
  all: '全部',
};

function FilterRangeBadge({ rangeKey }) {
  return <span className="dash-filter-badge">{RANGE_LABELS[rangeKey]}</span>;
}

function DashboardCardHead({ title, subtitle, rangeKey, actions, showFilterBadge = true }) {
  return (
    <div className="dashboard-card-head">
      <h3 className="dashboard-chart-title">
        {title}
        {subtitle && <span className="chart-subtitle">{subtitle}</span>}
      </h3>
      <div className="dashboard-card-head-right">
        {showFilterBadge && rangeKey != null && <FilterRangeBadge rangeKey={rangeKey} />}
        {actions}
      </div>
    </div>
  );
}

function truncateLabel(text, maxLen = 14) {
  if (!text) return '-';
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen)}…`;
}

function TopRankBadge({ rank }) {
  const n = rank + 1;
  if (n === 1) return <span className="top-class-rank top-class-rank--gold">{n}</span>;
  if (n === 2) return <span className="top-class-rank top-class-rank--silver">{n}</span>;
  if (n === 3) return <span className="top-class-rank top-class-rank--bronze">{n}</span>;
  return <span className="top-class-rank top-class-rank--plain">#{n}</span>;
}

const ACC_BAR_COLORS = {
  训练集: '#66BB6A',
  验证集: '#43A047',
  测试集: '#2E7D32',
};

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTrendRange(range) {
  const end = new Date();
  const endStr = formatLocalDate(end);
  if (range === 'all') return {};
  const start = new Date();
  if (range === '7d') start.setDate(end.getDate() - 6);
  else if (range === '30d') start.setDate(end.getDate() - 29);
  return { start: formatLocalDate(start), end: endStr };
}

function filterRecordsByRange(records, range) {
  if (!records?.length || (!range.start && !range.end)) return records || [];
  return records.filter((record) => {
    const date = getRecordLocalDate(record);
    if (!date) return false;
    if (range.start && date < range.start) return false;
    if (range.end && date > range.end) return false;
    return true;
  });
}

function getRecordLocalDate(record) {
  if (!record?.created_at) return null;
  const isoDate = record.created_at.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  return formatLocalDate(new Date(record.created_at));
}

function buildDistributionFromRecords(records, templateItems = []) {
  const countMap = {};
  records.forEach((record) => {
    const name =
      record.major_class?.name || record.predicted_category?.major_class?.name;
    if (name) countMap[name] = (countMap[name] || 0) + 1;
  });
  const total = records.length;

  const items = (templateItems || []).map((item) => ({
    ...item,
    count: countMap[item.name] || 0,
    ratio: total > 0 ? (countMap[item.name] || 0) / total : 0,
  }));

  return { total, items };
}

function buildTopClassesFromRecords(records, n) {
  const map = new Map();
  records.forEach((record) => {
    const cat = record.predicted_category || record.category;
    const name = cat?.name;
    if (!name) return;
    const id = cat?.id ?? record.category_id;
    const key = id ?? name;
    const existing = map.get(key) || {
      category_id: id,
      name,
      code: cat?.code,
      major_class: record.major_class?.name || cat?.major_class?.name,
      count: 0,
    };
    existing.count += 1;
    map.set(key, existing);
  });

  return {
    n,
    items: [...map.values()].sort((a, b) => b.count - a.count).slice(0, n),
  };
}

function filterTrendByRange(items, range) {
  if (!items?.length || (!range.start && !range.end)) return items || [];
  return items.filter((item) => {
    const date = item.date?.slice(0, 10);
    if (!date) return false;
    if (range.start && date < range.start) return false;
    if (range.end && date > range.end) return false;
    return true;
  });
}

function sumTrendCounts(items) {
  return (items || []).reduce((sum, item) => sum + (item.count || 0), 0);
}

function DistributionBar({ name, count, ratio }) {
  const pct = Math.round(ratio * 100);
  const width = Math.max(ratio * 100, count > 0 ? 2 : 0);
  const color = WASTE_COLORS[name] || '#9E9E9E';

  return (
    <div className="dash-distribution-item">
      <span className="dash-distribution-name">{name}</span>
      <div className="dash-distribution-bar-row">
        <div className="dash-distribution-track">
          <div
            className="dash-distribution-fill"
            style={{ width: `${width}%`, backgroundColor: color }}
          />
        </div>
        <span className="dash-distribution-meta">
          {count} 次 ({pct}%)
        </span>
      </div>
    </div>
  );
}

function AccuracyBar({ label, value }) {
  const pct = value != null ? value * 100 : 0;
  return (
    <div className="acc-bar-row">
      <span className="acc-bar-label">{label}</span>
      <div className="acc-bar-track">
        <div
          className="acc-bar-fill"
          style={{
            width: `${pct}%`,
            backgroundColor: ACC_BAR_COLORS[label] || '#4CAF50',
          }}
        />
      </div>
      <span className="acc-bar-value">{value != null ? `${pct.toFixed(1)}%` : '-'}</span>
    </div>
  );
}

function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

function TrendLineChart({ items }) {
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const chart = useMemo(() => {
    if (!items?.length) return null;

    const width = 520;
    const height = 180;
    const pad = { top: 20, right: 24, bottom: 28, left: 40 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const maxCount = Math.max(...items.map((i) => i.count), 1);
    const yTicks = 4;

    const points = items.map((item, i) => {
      const x = pad.left + (items.length === 1 ? innerW / 2 : (i / (items.length - 1)) * innerW);
      const y = pad.top + innerH - (item.count / maxCount) * innerH;
      return { x, y, item, index: i };
    });

    const gridLines = Array.from({ length: yTicks + 1 }, (_, i) => {
      const y = pad.top + (i / yTicks) * innerH;
      const value = Math.round(maxCount * (1 - i / yTicks));
      return { y, value };
    });

    return { width, height, pad, innerW, innerH, maxCount, points, gridLines, path: buildSmoothPath(points) };
  }, [items]);

  if (!chart) return null;

  const hovered = hoveredIndex != null ? chart.points[hoveredIndex] : null;

  return (
    <div className="dash-trend-chart">
      {hovered && (
        <div className="dash-trend-tooltip">
          {hovered.item.date}：{hovered.item.count} 次识别
        </div>
      )}
      <svg
        className="dash-trend-svg"
        viewBox={`0 0 ${chart.width} ${chart.height}`}
        role="img"
        aria-label="识别趋势折线图"
      >
        {chart.gridLines.map((line) => (
          <g key={line.y}>
            <line
              x1={chart.pad.left}
              y1={line.y}
              x2={chart.width - chart.pad.right}
              y2={line.y}
              className="dash-trend-grid-line"
            />
            <text x={chart.pad.left - 8} y={line.y + 4} className="dash-trend-axis-label" textAnchor="end">
              {line.value}
            </text>
          </g>
        ))}

        <path d={chart.path} className="dash-trend-line" fill="none" />

        {chart.points.map((point) => (
          <g key={point.index}>
            <circle
              cx={point.x}
              cy={point.y}
              r={hoveredIndex === point.index ? 6 : 4}
              className={`dash-trend-dot ${hoveredIndex === point.index ? 'dash-trend-dot--active' : ''}`}
              onMouseEnter={() => setHoveredIndex(point.index)}
              onMouseLeave={() => setHoveredIndex(null)}
            />
            <text
              x={point.x}
              y={chart.height - 6}
              className="dash-trend-x-label"
              textAnchor="middle"
            >
              {point.item.date?.slice(5) || '-'}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function ConfusionHeatmap({ data }) {
  if (!data?.labels?.length || !data?.matrix?.length) {
    return <p className="help-note">暂无混淆矩阵数据</p>;
  }
  return (
    <div className="confusion-wrap">
      <table className="confusion-table">
        <thead>
          <tr>
            <ConfusionCornerHeader />
            {data.labels.map((l, i) => (
              <th key={i} scope="col" className="confusion-label-th" title={l}>
                {truncateLabel(l)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.matrix.map((row, i) => (
            <tr key={i}>
              <th scope="row" className="confusion-label-th" title={data.labels[i]}>
                {truncateLabel(data.labels[i])}
              </th>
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

function CorrectionCategoryList({ title, items, emptyText }) {
  return (
    <div className="dash-correction-list-block dash-correction-list-block--rank">
      <h4 className="dash-correction-list-title">{title}</h4>
      {items?.length > 0 ? (
        <ul className="top-classes-list">
          {items.map((item, idx) => (
            <li key={item.category_id || item.code || idx} className="top-class-item">
              <TopRankBadge rank={idx} />
              <span className="top-class-name">{item.name}</span>
              <span className="top-class-major">{item.major_class}</span>
              <span className="top-class-count">{item.count} 次</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="help-note">{emptyText}</p>
      )}
    </div>
  );
}

function CorrectionSummarySection({ data, rangeKey }) {
  const correctedCount = data?.corrected_count ?? 0;
  const misclassifiedCount = data?.misclassified_count ?? 0;
  const correctionRate =
    data?.correction_rate != null ? `${(data.correction_rate * 100).toFixed(1)}%` : '-';
  const pairs = data?.correction_pairs || [];

  return (
    <div className="dashboard-chart-card dashboard-chart-card--full dash-correction-section">
      <DashboardCardHead
        title="用户修正统计"
        subtitle=" · 用户在前端修正误分类别的汇总"
        rangeKey={rangeKey}
      />

      <div className="dash-correction-summary-grid">
        <div className="dash-correction-stat">
          <span className="dash-correction-stat-value dash-correction-stat-value--primary">
            {correctedCount}
          </span>
          <span className="dash-correction-stat-label">修正次数</span>
        </div>
        <div className="dash-correction-stat">
          <span className="dash-correction-stat-value">{misclassifiedCount}</span>
          <span className="dash-correction-stat-label">误判修正</span>
          <span className="dash-correction-stat-hint">修正后与原预测不一致</span>
        </div>
        <div className="dash-correction-stat">
          <span className="dash-correction-stat-value">{correctionRate}</span>
          <span className="dash-correction-stat-label">修正率</span>
          <span className="dash-correction-stat-hint">修正次数 / 识别总次数</span>
        </div>
      </div>

      <div className="dash-correction-columns">
        <CorrectionCategoryList
          title="被修正最多的原预测"
          items={data?.top_mispredicted_categories}
          emptyText="该时间范围内暂无原预测修正数据"
        />
        <CorrectionCategoryList
          title="修正目标 Top"
          items={data?.top_corrected_to_categories}
          emptyText="该时间范围内暂无修正目标数据"
        />
        <div className="dash-correction-list-block dash-correction-list-block--pairs">
          <h4 className="dash-correction-list-title">原预测 → 修正类别</h4>
          {pairs.length > 0 ? (
            <ul className="dash-correction-pairs">
              {pairs.map((pair, idx) => (
                <li key={`${pair.from_code}-${pair.to_code}-${idx}`} className="dash-correction-pair">
                  <div className="dash-correction-pair-flow">
                    <span
                      className="dash-correction-pair-chip dash-correction-pair-chip--from"
                      title={pair.from_code}
                    >
                      {pair.from_name}
                    </span>
                    <span className="dash-correction-pair-arrow" aria-hidden="true">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M5 12h14M13 6l6 6-6 6"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <span
                      className="dash-correction-pair-chip dash-correction-pair-chip--to"
                      title={pair.to_code}
                    >
                      {pair.to_name}
                    </span>
                  </div>
                  <span className="dash-correction-pair-count">{pair.count} 次</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="help-note">该时间范围内暂无修正组合数据</p>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [trendRange, setTrendRange] = useState('7d');
  const [distribution, setDistribution] = useState(null);
  const [trend, setTrend] = useState(null);
  const [modelAccuracy, setModelAccuracy] = useState(null);
  const [confusion, setConfusion] = useState(null);
  const [topClasses, setTopClasses] = useState(null);
  const [correctionSummary, setCorrectionSummary] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [aiOnline, setAiOnline] = useState(null);

  useEffect(() => {
    loadStats();
    setAiResult(null);
    setAiError('');
  }, [trendRange]);

  const refreshAiStatus = useCallback(() => {
    apiService
      .getAiStatus()
      .then((res) => {
        const ok = res.data?.reachable && res.data?.model_available;
        setAiOnline(ok);
      })
      .catch(() => setAiOnline(false));
  }, []);

  useEffect(() => {
    refreshAiStatus();
  }, [refreshAiStatus]);

  const handleAnalysisModelSwitch = () => {
    refreshAiStatus();
    setAiResult(null);
    setAiError('');
  };

  const runDashboardAi = async () => {
    if (aiLoading) return;
    setAiLoading(true);
    setAiError('');
    const range = getTrendRange(trendRange);
    try {
      const res = await apiService.postDashboardAiInsights({
        start: range.start,
        end: range.end,
      });
      setAiResult(res.data);
    } catch (err) {
      setAiError(formatAiError(err));
      setAiResult(null);
    } finally {
      setAiLoading(false);
    }
  };

  const loadStats = async () => {
    setLoading(true);
    setError('');
    const range = getTrendRange(trendRange);
    const hasRange = Boolean(range.start || range.end);
    try {
      const [trendData, modelData, confusionData, allDistData, correctionData] = await Promise.all([
        apiService.getRecognitionTrend('day', {}),
        apiService.getModelAccuracy(),
        apiService.getConfusionMatrix(),
        apiService.getClassDistribution(),
        apiService.getCorrectionSummary({
          start: range.start,
          end: range.end,
        }),
      ]);

      setCorrectionSummary(correctionData.data);

      const allTrendItems = trendData.data?.items || [];
      const filteredTrendItems = filterTrendByRange(allTrendItems, range);
      setTrend({
        ...trendData.data,
        items: filteredTrendItems,
      });
      setModelAccuracy(modelData.data);
      setConfusion(confusionData.data);

      const distTemplate = allDistData.data?.items || [];

      if (!hasRange) {
        const topData = await apiService.getTopClasses(5);
        setDistribution(allDistData.data);
        setTopClasses(topData.data);
      } else {
        const records = await apiService.fetchAllRecords();
        const filteredRecords = filterRecordsByRange(records, range);

        if (filteredRecords.length > 0) {
          setDistribution(buildDistributionFromRecords(filteredRecords, distTemplate));
          setTopClasses(buildTopClassesFromRecords(filteredRecords, 5));
        } else if (filteredTrendItems.length > 0) {
          const total = sumTrendCounts(filteredTrendItems);
          setDistribution({
            total,
            items: distTemplate.map((item) => ({ ...item, count: 0, ratio: 0 })),
          });
          setTopClasses({ n: 5, items: [] });
        } else {
          setDistribution({ total: 0, items: distTemplate.map((item) => ({ ...item, count: 0, ratio: 0 })) });
          setTopClasses({ n: 5, items: [] });
        }
      }
    } catch (err) {
      setError(err.message || '加载统计数据失败');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <AdminLayout title="数据统计">
        <div className="loading admin-table-loading">
          <div className="spinner" />
        </div>
      </AdminLayout>
    );
  }

  const modelName = modelAccuracy?.name || '-';
  const testAcc =
    modelAccuracy?.test_acc != null ? `${(modelAccuracy.test_acc * 100).toFixed(1)}%` : '-';

  return (
    <AdminLayout title="数据统计">
      {error && <div className="alert alert-error">{error}</div>}

      <div className="dashboard-ai-bar">
        <div className="dashboard-ai-bar-left">
          <h2 className="dashboard-ai-bar-title">AI 数据解读</h2>
          <p className="dashboard-ai-bar-desc">
            基于当前筛选区间内的仪表盘数据，分析可靠性、数据充分性与可解释性
          </p>
          <AiAnalysisModelPicker onSwitch={handleAnalysisModelSwitch} />
          {aiOnline === false && (
            <p className="dashboard-ai-offline">当前分析模型未就绪，请检查 Ollama 或切换其他模型</p>
          )}
          {aiOnline === true && (
            <p className="dashboard-ai-online">Ollama 已连接，当前模型可用</p>
          )}
        </div>
        <div className="dashboard-ai-bar-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={aiLoading}
            onClick={runDashboardAi}
          >
            {aiLoading ? '分析中…' : '生成 AI 解读'}
          </button>
        </div>
      </div>

      {aiError && <div className="alert alert-error">{aiError}</div>}
      {aiLoading && (
        <div className="dashboard-chart-card ai-insight-card">
          <AiLoadingBlock />
        </div>
      )}
      {!aiLoading && aiResult?.analysis && (
        <div className="dashboard-chart-card ai-insight-card">
          <AiInsightPanel
            analysis={aiResult.analysis}
            mode="dashboard"
            modelUsed={aiResult.model_used}
          />
        </div>
      )}

      <div className="dashboard-stats-grid">
        <div className="dashboard-stat-card">
          <FilterRangeBadge rangeKey={trendRange} />
          <div className="dashboard-stat-value">{distribution?.total || 0}</div>
          <div className="dashboard-stat-label">识别总次数</div>
        </div>
        <div className="dashboard-stat-card">
          <FilterRangeBadge rangeKey={trendRange} />
          <div className="dashboard-stat-value dashboard-stat-value--correction">
            {correctionSummary?.corrected_count ?? 0}
          </div>
          <div className="dashboard-stat-label">修正次数</div>
        </div>
        <div className="dashboard-stat-card">
          <FilterRangeBadge rangeKey={trendRange} />
          <div className="dashboard-stat-value dashboard-stat-value--model" title={modelName}>
            {modelName}
          </div>
          <div className="dashboard-stat-label">当前模型</div>
        </div>
        <div className="dashboard-stat-card">
          <FilterRangeBadge rangeKey={trendRange} />
          <div className="dashboard-stat-value">{testAcc}</div>
          <div className="dashboard-stat-label">测试准确率</div>
        </div>
      </div>

      <div className="dashboard-charts-grid">
        <div className="dashboard-chart-card">
          <DashboardCardHead title="四大类识别分布" rangeKey={trendRange} />
          <div className="dash-distribution-list">
            {distribution?.items?.map((item) => (
              <DistributionBar
                key={item.major_class_id}
                name={item.name}
                count={item.count}
                ratio={item.ratio}
              />
            ))}
          </div>
        </div>

        <div className="dashboard-chart-card">
          <DashboardCardHead
            title="识别趋势"
            rangeKey={trendRange}
            showFilterBadge={false}
            actions={
              <div className="dash-range-tabs">
                {[
                  { key: '7d', label: '近7天' },
                  { key: '30d', label: '近30天' },
                  { key: 'all', label: '全部' },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    className={`dash-range-tab ${trendRange === tab.key ? 'dash-range-tab--active' : ''}`}
                    onClick={() => setTrendRange(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            }
          />
          {trend?.items?.length > 0 ? (
            <TrendLineChart items={trend.items} />
          ) : (
            <div className="dashboard-chart-empty">
              <p>该时间范围内暂无趋势数据</p>
            </div>
          )}
        </div>

        <div className="dashboard-chart-card">
          <DashboardCardHead title="模型准确率" rangeKey={trendRange} />
          {modelAccuracy && (
            <div className="accuracy-bars">
              <AccuracyBar label="训练集" value={modelAccuracy.train_acc} />
              <AccuracyBar label="验证集" value={modelAccuracy.val_acc} />
              <AccuracyBar label="测试集" value={modelAccuracy.test_acc} />
            </div>
          )}
        </div>

        <div className="dashboard-chart-card">
          <DashboardCardHead title="细分类识别 Top-5" rangeKey={trendRange} />
          {topClasses?.items?.length > 0 ? (
            <ul className="top-classes-list">
              {topClasses.items.map((item, idx) => (
                <li key={item.category_id || idx} className="top-class-item">
                  <TopRankBadge rank={idx} />
                  <span className="top-class-name">{item.name}</span>
                  <span className="top-class-major">{item.major_class}</span>
                  <span className="top-class-count">{item.count} 次</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="help-note">暂无数据</p>
          )}
        </div>
      </div>

      <CorrectionSummarySection data={correctionSummary} rangeKey={trendRange} />

      <div className="dashboard-chart-card dashboard-chart-card--full">
        <DashboardCardHead
          title="混淆矩阵"
          subtitle={confusion?.model_name ? ` · ${confusion.model_name}` : null}
          rangeKey={trendRange}
        />
        <ConfusionHeatmap data={confusion?.confusion_matrix} />
      </div>
    </AdminLayout>
  );
}

export default AdminDashboard;
