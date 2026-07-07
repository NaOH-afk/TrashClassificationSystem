import React, { useMemo } from 'react';
import {
  buildModelAliasMap,
  formatCompareList,
  localizeAiList,
  localizeAiText,
  normalizeAiList,
} from '../../utils/aiText';

const LEVEL_LABELS = { low: '偏低', medium: '中等', high: '较好' };
const LEVEL_CLASS = {
  low: 'ai-level--low',
  medium: 'ai-level--medium',
  high: 'ai-level--high',
};

function renderListItem(item) {
  if (item == null) return '';
  if (typeof item === 'string') return item;
  if (typeof item === 'object') return item.detail || item.title || item.reason || '';
  return String(item);
}

function InsightDimensionCard({ title, data }) {
  if (!data) return null;
  const level = data.level || 'medium';
  const reasons = normalizeAiList(data.reasons);
  return (
    <div className="ai-dimension-card">
      <div className="ai-dimension-head">
        <h4 className="ai-dimension-title">{title}</h4>
        <span className={`ai-level-badge ${LEVEL_CLASS[level] || ''}`}>
          {LEVEL_LABELS[level] || level}
          {data.score != null && <span className="ai-level-score"> · {data.score}</span>}
        </span>
      </div>
      {data.summary && <p className="ai-dimension-summary">{data.summary}</p>}
      {reasons.length > 0 && (
        <ul className="ai-bullet-list">
          {reasons.map((r, i) => (
            <li key={i}>{renderListItem(r)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BulletSection({ title, items, hint, emptyText, localize }) {
  const list = localize ? localizeAiList(items, localize) : normalizeAiList(items);
  return (
    <div className="ai-section">
      <h4 className="ai-section-title">{title}</h4>
      {hint && <p className="ai-section-hint">{hint}</p>}
      {list.length > 0 ? (
        <ul className="ai-bullet-list ai-recommendations-list">
          {list.map((item, i) => (
            <li key={i}>{renderListItem(item)}</li>
          ))}
        </ul>
      ) : (
        <p className="ai-empty-hint">{emptyText || '暂无内容'}</p>
      )}
    </div>
  );
}

function PatternSection({ patterns }) {
  const list = normalizeAiList(patterns);
  if (!list.length) return null;
  return (
    <div className="ai-section">
      <h4 className="ai-section-title">数据规律</h4>
      <ul className="ai-pattern-list">
        {list.map((p, i) => (
          <li key={i}>
            {typeof p === 'string' ? (
              p
            ) : (
              <>
                {p.title && <strong>{p.title}</strong>}
                {p.detail && <span>{p.title ? ' — ' : ''}{p.detail}</span>}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CorrelationSection({ correlations }) {
  const list = normalizeAiList(correlations);
  if (!list.length) return null;
  return (
    <div className="ai-section">
      <h4 className="ai-section-title">指标关联</h4>
      <ul className="ai-bullet-list">
        {list.map((c, i) => (
          <li key={i}>
            {normalizeAiList(c.metrics).length > 0 && (
              <span className="ai-correlation-metrics">
                {normalizeAiList(c.metrics).join(' · ')}：
              </span>
            )}
            {typeof c === 'string' ? c : c.detail}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ModelSingleAnalysis({ model, localize }) {
  if (!model) return null;
  const loc = (t) => (localize ? localizeAiText(t, localize) : t);

  return (
    <>
      <p className="ai-section-hint">基于该模型的准确率与混淆矩阵，AI 给出的适用场景分析</p>
      {model.overall_assessment && (
        <div className="ai-summary-block">
          <p className="ai-summary-label">总体评价</p>
          <p className="ai-summary-text">{loc(model.overall_assessment)}</p>
        </div>
      )}
      {model.metrics_comment && (
        <div className="ai-section">
          <h4 className="ai-section-title">指标解读</h4>
          <ul className="ai-bullet-list ai-metrics-comment-list">
            {model.metrics_comment.train_acc && (
              <li>训练集：{loc(model.metrics_comment.train_acc)}</li>
            )}
            {model.metrics_comment.val_acc && (
              <li>验证集：{loc(model.metrics_comment.val_acc)}</li>
            )}
            {model.metrics_comment.test_acc && (
              <li>测试集：{loc(model.metrics_comment.test_acc)}</li>
            )}
            {model.metrics_comment.overfit_risk && (
              <li>过拟合风险：{loc(model.metrics_comment.overfit_risk)}</li>
            )}
          </ul>
        </div>
      )}
      {model.suitable_for?.length > 0 && (
        <div className="ai-section">
          <h4 className="ai-section-title">擅长场景</h4>
          <ul className="ai-tag-detail-list">
            {model.suitable_for.map((item, i) => (
              <li key={i}>
                <span className="ai-tag ai-tag--good">{item.category}</span>
                <span>{loc(item.reason)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {model.weak_at?.length > 0 && (
        <div className="ai-section">
          <h4 className="ai-section-title">薄弱场景</h4>
          <ul className="ai-tag-detail-list">
            {model.weak_at.map((item, i) => (
              <li key={i}>
                <span className="ai-tag ai-tag--warn">{item.category}</span>
                <span>{loc(item.reason)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function resolvePreferredName(preferred, modelA, modelB, localize) {
  if (!preferred) return '暂无推荐';
  if (preferred === 'model_a') return modelA?.name || '模型 A';
  if (preferred === 'model_b') return modelB?.name || '模型 B';
  return localize ? localizeAiText(preferred, localize) : preferred;
}

function CompareModelLegend({ modelA, modelB }) {
  if (!modelA?.name && !modelB?.name) return null;
  return (
    <div className="ai-compare-legend" role="note" aria-label="对比模型指代说明">
      <span className="ai-compare-legend-title">文中指代</span>
      <div className="ai-compare-legend-items">
        {modelA?.name && (
          <div className="ai-compare-legend-item">
            <span className="ai-compare-legend-tag">A</span>
            <span className="ai-compare-legend-name">{modelA.name}</span>
          </div>
        )}
        {modelB?.name && (
          <div className="ai-compare-legend-item">
            <span className="ai-compare-legend-tag ai-compare-legend-tag--b">B</span>
            <span className="ai-compare-legend-name">{modelB.name}</span>
          </div>
        )}
      </div>
      <p className="ai-compare-legend-hint">摘要与建议里的「模型 A / 模型 B」将自动替换为左侧名称</p>
    </div>
  );
}

function ModelCompareAnalysis({ analysis }) {
  const { comparison, model_a, model_b } = analysis || {};
  const aliasMap = useMemo(() => buildModelAliasMap(model_a, model_b), [model_a, model_b]);
  const loc = (t) => localizeAiText(t, aliasMap);

  if (!comparison && !model_a && !model_b) return null;

  const winnerKey = comparison?.overall_winner;
  const winnerName =
    winnerKey === 'model_a'
      ? model_a?.name
      : winnerKey === 'model_b'
        ? model_b?.name
        : winnerKey === 'tie'
          ? null
          : null;

  const models = [
    { data: model_a, key: 'model_a' },
    { data: model_b, key: 'model_b' },
  ].filter((m) => m.data);

  return (
    <>
      <p className="ai-section-hint">
        以下为两个模型在相同评估指标（训练/验证/测试准确率、混淆矩阵）上的 AI 对比结论，供选型参考。
      </p>

      <CompareModelLegend modelA={model_a} modelB={model_b} />

      {comparison?.summary && (
        <div className="ai-summary-block">
          <p className="ai-summary-label">总体对比摘要</p>
          <p className="ai-summary-text">{loc(comparison.summary)}</p>
        </div>
      )}

      {winnerName && (
        <div className="ai-winner-card">
          <span className="ai-winner-label">综合更优</span>
          <span className="ai-winner-name">{winnerName}</span>
        </div>
      )}
      {winnerKey === 'tie' && (
        <div className="ai-winner-card ai-winner-card--tie">
          <span className="ai-winner-label">综合表现</span>
          <span className="ai-winner-name">两者相当</span>
        </div>
      )}

      {comparison?.by_scenario?.length > 0 && (
        <div className="ai-section">
          <h4 className="ai-section-title">分场景建议</h4>
          <p className="ai-section-hint">按垃圾大类或业务场景，推荐优先使用的模型</p>
          <div className="ai-scenario-cards">
            {comparison.by_scenario.map((s, i) => {
              const prefName = resolvePreferredName(s.preferred_model, model_a, model_b, aliasMap);
              return (
                <div key={i} className="ai-scenario-card">
                  <div className="ai-scenario-card-head">
                    <span className="ai-scenario-name">{s.scenario}</span>
                    <span className="ai-scenario-pref">
                      推荐 <strong className="ai-scenario-pref-name">{prefName}</strong>
                    </span>
                  </div>
                  {s.reason && <p className="ai-scenario-reason">{loc(s.reason)}</p>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {models.length > 0 && (
        <div className="ai-section ai-section--compare-models">
          <h4 className="ai-section-title">参与对比的模型</h4>
          <p className="ai-section-hint">左侧为模型 A，右侧为模型 B；与上方「文中指代」一致</p>
          <div className="ai-compare-grid">
            {models.map(({ data, key }) => {
              const isWinner = winnerKey === key;
              const isLoser = winnerKey && winnerKey !== 'tie' && winnerKey !== key;
              const roleLabel = isWinner
                ? '综合表现更优'
                : isLoser
                  ? '对照模型'
                  : '参与对比';
              const strengths = formatCompareList(data.strengths, aliasMap);
              const bestFor = formatCompareList(data.best_for, aliasMap);
              const weaknesses = formatCompareList(data.weaknesses, aliasMap);

              return (
                <div
                  key={data.model_id ?? key}
                  className={`ai-compare-model-card ${isWinner ? 'ai-compare-model-card--winner' : ''} ${isLoser ? 'ai-compare-model-card--loser' : ''}`}
                >
                  <span className="ai-compare-model-role">{roleLabel}</span>
                  <h4 className="ai-compare-model-name">
                    <span className={`ai-compare-model-abadge ${key === 'model_b' ? 'ai-compare-model-abadge--b' : ''}`}>
                      {key === 'model_a' ? 'A' : 'B'}
                    </span>
                    {data.name}
                  </h4>
                  {strengths?.length > 0 && (
                    <div className="ai-compare-model-block">
                      <p className="ai-compare-label">主要优势</p>
                      <ul className="ai-bullet-list ai-compare-model-list">
                        {strengths.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {bestFor?.length > 0 && (
                    <div className="ai-compare-model-block">
                      <p className="ai-compare-label">更适合</p>
                      <ul className="ai-bullet-list ai-compare-model-list">
                        {bestFor.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {weaknesses?.length > 0 && (
                    <div className="ai-compare-model-block">
                      <p className="ai-compare-label">相对不足</p>
                      <ul className="ai-bullet-list ai-compare-model-list">
                        {weaknesses.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {!strengths?.length && !bestFor?.length && !weaknesses?.length && (
                    <p className="ai-compare-model-empty">暂无分项说明，请结合上方摘要与分场景建议</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

export function AiInsightPanel({ analysis, mode, modelUsed, onClose, showClose, embedded }) {
  const isDashboard =
    !!analysis && (!mode || mode === 'dashboard' || analysis.reliability);
  const isCompare =
    !!analysis && (analysis.mode === 'compare' || mode === 'compare');
  const aliasMap = useMemo(
    () =>
      isCompare && analysis
        ? buildModelAliasMap(analysis.model_a, analysis.model_b)
        : null,
    [isCompare, analysis]
  );

  if (!analysis) return null;

  const header = (
    <div className="ai-insight-panel-head">
      <div>
        <h3 className="ai-insight-title">AI 分析结论</h3>
        {modelUsed && (
          <p className="ai-insight-meta">
            分析引擎：<span>{modelUsed}</span>
          </p>
        )}
      </div>
      {showClose && onClose && (
        <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
          ×
        </button>
      )}
    </div>
  );

  const body = (
    <div className="ai-insight-body">
      {isDashboard && (
        <>
          <p className="ai-section-hint">
            基于当前筛选区间内的识别统计、分布与趋势数据，由 AI 评估可靠性、数据充分性与可解释性。
          </p>
          <div className="ai-dimension-grid">
            <InsightDimensionCard title="可靠性" data={analysis.reliability} />
            <InsightDimensionCard title="数据量充分性" data={analysis.data_sufficiency} />
            <InsightDimensionCard title="解释性" data={analysis.interpretability} />
          </div>
          <PatternSection patterns={analysis.patterns} />
          <CorrelationSection correlations={analysis.correlations} />
          <BulletSection
            title="总体结论"
            items={analysis.conclusions}
            emptyText="暂无总体结论"
          />
          <BulletSection
            title="改进建议"
            items={analysis.recommendations}
            emptyText="暂无具体建议"
          />
        </>
      )}

      {!isDashboard && isCompare && <ModelCompareAnalysis analysis={analysis} />}
      {!isDashboard && !isCompare && (
        <ModelSingleAnalysis model={analysis.model} localize={aliasMap} />
      )}

      {!isDashboard && (
        <>
          {!isCompare && (
            <BulletSection
              title="结论"
              items={analysis.conclusions}
              localize={aliasMap}
              emptyText="暂无结论"
            />
          )}
          <BulletSection
            title="建议"
            items={analysis.recommendations}
            localize={aliasMap}
            hint={isCompare ? '结合对比结果，可采取的后续行动' : undefined}
            emptyText="暂无具体建议，可结合上方分析自行决策。"
          />
        </>
      )}
    </div>
  );

  if (embedded) {
    return (
      <>
        {header}
        {body}
      </>
    );
  }

  return (
    <div className="ai-insight-panel">
      {header}
      {body}
    </div>
  );
}

export function AiLoadingBlock({ message }) {
  return (
    <div className="ai-loading-block">
      <div className="spinner" />
      <p className="ai-loading-text">{message || 'AI 分析中，可能需要 30 秒～5 分钟，请稍候…'}</p>
      <p className="ai-loading-hint">请勿重复点击，分析完成前请保持页面打开</p>
    </div>
  );
}

export default AiInsightPanel;
