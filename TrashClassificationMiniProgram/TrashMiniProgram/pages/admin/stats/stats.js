const statsApi = require('../../../services/stats');
const userApi = require('../../../services/user');
const aiApi = require('../../../services/ai');
const {
  normalizeAiInsightsPayload,
  normalizeAnalysisPresets,
  formatAiStatusLine,
  buildAiLoadingHint,
  getAiErrorMessage,
} = require('../../../utils/ai-format');
const {
  normalizeClassDistribution,
  normalizeRecognitionTrend,
  filterRecognitionTrendByRange,
  buildRecognitionTrendFromRecords,
  normalizeModelAccuracyStats,
  normalizeTopClasses,
  normalizeConfusionMatrix,
} = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');

/** 与 drawTrendChart 内边距比例一致，用于点击热区定位 */
const TREND_CHART_PAD = { xPct: 6, yPct: 14 };

Page({
  events: {
    onBack() {
      nav.exitAdminSubToHub();
    },
  },

  data: {
    loading: false,
    refreshing: false,
    loaded: false,
    loadError: '',
    distribution: [],
    trendAllItems: [],
    trendItems: [],
    trendTotal: 0,
    trendMaxCount: 1,
    trendHasData: false,
    trendDailyReady: false,
    trendChartVisible: false,
    trendRangeEmpty: false,
    trendRange: 'all',
    trendTotalLabel: '合计',
    trendTipIndex: -1,
    trendTipLeft: 0,
    trendTipTop: 0,
    trendTipDate: '',
    trendTipCount: '',
    trendHint: '',
    trendSource: '',
    accuracy: null,
    topClasses: [],
    confusionHasData: false,
    aiModalVisible: false,
    aiIdle: true,
    aiLoading: false,
    aiError: '',
    aiView: null,
    aiShowEmpty: false,
    aiLoadingHint: '',
    aiPresets: [],
    aiSwitching: false,
    aiStatusText: '',
    aiStatusOk: false,
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    this.loadAll(false);
    this.refreshAiStatus();
  },

  onReload() {
    if (this.data.refreshing) return;
    this.setData({ refreshing: true });
    this.loadAll(true)
      .then(() => {
        dd.showToast({ type: 'success', content: '数据已更新', duration: 1500 });
      })
      .catch(() => {})
      .finally(() => this.setData({ refreshing: false }));
  },

  loadAll(isRefresh) {
    if (!isRefresh || !this.data.loaded) {
      this.setData({ loading: true, loadError: '' });
    }

    return Promise.all([
      statsApi.fetchClassDistribution(),
      statsApi.fetchRecognitionTrend('day'),
      statsApi.fetchModelAccuracy(),
      statsApi.fetchConfusionMatrix(),
      statsApi.fetchTopClasses(5),
    ])
      .then(([dist, trend, accuracy, matrix, top]) => this.applyTrendWithFallback(trend).then((trendData) => {
        const confusion = normalizeConfusionMatrix(matrix);

        const trendDailyReady =
          trendData.hasData && trendData.dailyBreakdown && !trendData.aggregateOnly;

        this.setData({
          loading: false,
          loaded: true,
          distribution: normalizeClassDistribution(dist),
          trendAllItems: trendData.items,
          trendHint: trendData.trendHint || '',
          trendSource: trendData.trendSource || '',
          accuracy: normalizeModelAccuracyStats(accuracy),
          topClasses: normalizeTopClasses(top),
          confusionHasData: confusion.hasData,
        });

        this.applyTrendRange(this.data.trendRange || 'all', trendDailyReady, trendData.items);
      }))
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          loadError: getErrorMessage(err, '加载统计失败'),
        });
      });
  },

  applyTrendWithFallback(trendApiData) {
    let trendData = normalizeRecognitionTrend(trendApiData);
    trendData.trendSource = 'api';
    trendData.trendHint = '';

    if (trendData.dailyBreakdown && !trendData.aggregateOnly) {
      return Promise.resolve(trendData);
    }

    return this.fetchRecordsForTrend()
      .then((records) => {
        const fromRecords = buildRecognitionTrendFromRecords(records);
        if (fromRecords.dailyBreakdown && fromRecords.items.length > 0) {
          fromRecords.trendSource = 'records';
          fromRecords.trendHint =
            '统计接口未返回按日明细，以下按识别记录创建时间汇总（与「历史」页一致）';
          return fromRecords;
        }
        if (trendData.hasData) {
          trendData.trendHint =
            '当前接口仅返回汇总次数，暂无按日拆分；请确认后端 recognition-trend 支持 granularity=day';
          return trendData;
        }
        return fromRecords.hasData
          ? { ...fromRecords, trendSource: 'records', trendHint: '按识别记录汇总' }
          : trendData;
      })
      .catch(() => {
        if (trendData.hasData) {
          trendData.trendHint =
            '当前接口仅返回汇总次数，暂无按日拆分';
        }
        return trendData;
      });
  },

  fetchRecordsForTrend() {
    const pageSize = 100;
    const maxPages = 30;
    let page = 1;
    const all = [];

    const loadPage = () =>
      userApi.fetchRecords(page, pageSize).then(({ items }) => {
        if (!items || !items.length) return all;
        all.push(...items);
        if (items.length < pageSize || page >= maxPages) return all;
        page += 1;
        return loadPage();
      });

    return loadPage();
  },

  isTrendChartVisible(items) {
    if (!items || !items.length) return false;
    return !(items.length === 1 && items[0].labelShort === '-');
  },

  trendTotalLabelForRange(range) {
    if (range === '7') return '合计（近7天）';
    if (range === '30') return '合计（近30天）';
    return '合计';
  },

  enrichTrendChartItems(items, maxCount) {
    const len = (items || []).length;
    const innerW = 100 - TREND_CHART_PAD.xPct * 2;
    const innerH = 100 - TREND_CHART_PAD.yPct * 2;
    const safeMax = Math.max(1, maxCount || 1);

    return (items || []).map((item, i) => {
      const xRatio = len > 1 ? i / (len - 1) : 0.5;
      const yRatio = item.count / safeMax;
      const hitLeft = TREND_CHART_PAD.xPct + xRatio * innerW;
      const hitTop = TREND_CHART_PAD.yPct + (1 - yRatio) * innerH;
      const dateLabel =
        item.sortKey && item.sortKey.length >= 10 ? item.sortKey : item.labelShort || item.label;

      return {
        ...item,
        hitLeft,
        hitTop,
        countText: `${item.count}次`,
        tipDate: dateLabel,
        tipCount: `${item.count} 次`,
      };
    });
  },

  applyTrendRange(range, trendDailyReady, allItemsOverride) {
    const dailyReady =
      trendDailyReady != null ? trendDailyReady : this.data.trendDailyReady;
    const allItems = allItemsOverride || this.data.trendAllItems || [];
    const filtered = filterRecognitionTrendByRange(allItems, range);
    const trendItems = this.enrichTrendChartItems(filtered.items, filtered.maxCount);
    const trendChartVisible = dailyReady && this.isTrendChartVisible(filtered.items);
    const trendRangeEmpty =
      dailyReady && allItems.length > 0 && filtered.items.length === 0;

    this.setData(
      {
        trendRange: range,
        trendDailyReady: dailyReady,
        trendItems,
        trendTotal: filtered.total,
        trendMaxCount: filtered.maxCount,
        trendHasData: filtered.hasData,
        trendChartVisible,
        trendRangeEmpty,
        trendTotalLabel: this.trendTotalLabelForRange(range),
        trendTipIndex: -1,
      },
      () => {
        if (trendChartVisible) {
          setTimeout(() => this.drawTrendChart(), 120);
        }
      },
    );
  },

  onTrendRangeTap(e) {
    const range = e.currentTarget.dataset.range;
    if (!range || range === this.data.trendRange) return;
    this.applyTrendRange(range);
  },

  onTrendPointTap(e) {
    const index = Number(e.currentTarget.dataset.index);
    const item = this.data.trendItems[index];
    if (!item) return;

    const tipTop = Math.max(4, (item.hitTop || 0) - 16);
    this.setData({
      trendTipIndex: index,
      trendTipLeft: item.hitLeft,
      trendTipTop: tipTop,
      trendTipDate: item.tipDate,
      trendTipCount: item.tipCount,
    });
    this.drawTrendChart(index);
  },

  onTrendChartDismissTip() {
    if (this.data.trendTipIndex < 0) return;
    this.setData({ trendTipIndex: -1 });
    this.drawTrendChart(-1);
  },

  drawTrendChart(activeIndex) {
    const { trendItems, trendMaxCount } = this.data;
    if (!trendItems || !trendItems.length) return;

    const highlightIndex =
      activeIndex != null && activeIndex >= 0 ? activeIndex : this.data.trendTipIndex;

    const query = dd.createSelectorQuery();
    query.select('#trendCanvas').boundingClientRect();
    query.exec((res) => {
      const rect = res && res[0];
      if (!rect || !rect.width) return;

      const w = rect.width;
      const h = rect.height;
      const padX = 20;
      const padY = 16;
      const chartW = w - padX * 2;
      const chartH = h - padY * 2;
      const ctx = dd.createCanvasContext('trendCanvas');
      const len = trendItems.length;

      ctx.setFillStyle('#fafafa');
      ctx.fillRect(0, 0, w, h);

      ctx.setStrokeStyle('#eef0f3');
      ctx.setLineWidth(1);
      for (let i = 0; i <= 3; i += 1) {
        const y = padY + (chartH / 3) * i;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(w - padX, y);
        ctx.stroke();
      }

      const coords = trendItems.map((p, i) => {
        const x = padX + (len > 1 ? (i / (len - 1)) * chartW : chartW / 2);
        const y = padY + chartH - (p.count / trendMaxCount) * chartH;
        return { x, y };
      });

      if (coords.length > 1) {
        ctx.setStrokeStyle('#1677ff');
        ctx.setLineWidth(2);
        ctx.beginPath();
        coords.forEach((pt, i) => {
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }

      coords.forEach((pt, i) => {
        const item = trendItems[i];
        const isActive = i === highlightIndex;
        const count = item.count != null ? item.count : 0;

        ctx.setFillStyle(isActive ? '#0958d9' : '#1677ff');
        ctx.setFontSize(isActive ? 11 : 10);
        ctx.setTextAlign('center');
        ctx.fillText(`${count}次`, pt.x, Math.max(padY + 4, pt.y - 10));

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isActive ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();

        if (isActive) {
          ctx.setStrokeStyle('#1677ff');
          ctx.setLineWidth(2);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      ctx.draw();
    });
  },

  onConfusionTap() {
    if (!this.data.confusionHasData) return;
    nav.openAdminNestedPage(ROUTES.ADMIN_STATS_CONFUSION, null, ROUTES.ADMIN_STATS);
  },

  refreshAiStatus() {
    aiApi
      .fetchAiStatus()
      .then((status) => {
        const line = formatAiStatusLine(status);
        this.setData({ aiStatusText: line.text, aiStatusOk: line.online });
      })
      .catch(() => {
        this.setData({ aiStatusText: 'AI 状态未检测', aiStatusOk: false });
      });
  },

  loadAiPresets() {
    return aiApi.fetchAnalysisModels().then((data) => {
      const aiPresets = normalizeAnalysisPresets(data);
      this.setData({
        aiPresets,
        aiLoadingHint: buildAiLoadingHint(aiPresets),
      });
    });
  },

  onOpenAiInsights() {
    if (this.data.aiLoading) return;
    this._aiReqId = 0;
    this.setData({
      aiModalVisible: true,
      aiIdle: true,
      aiError: '',
      aiView: null,
      aiShowEmpty: false,
    });
    this.loadAiPresets().catch(() => {});
  },

  dismissAiModal() {
    this._aiReqId = (this._aiReqId || 0) + 1;
    this.setData({
      aiModalVisible: false,
      aiLoading: false,
      aiIdle: true,
      aiError: '',
      aiView: null,
      aiShowEmpty: false,
    });
  },

  onCloseAiModal() {
    this.dismissAiModal();
  },

  onAiCancel() {
    this.dismissAiModal();
  },

  onAiModalCatch() {},

  onSwitchAiPreset(e) {
    const modelId = e.currentTarget.dataset.id;
    if (!modelId || this.data.aiSwitching || this.data.aiLoading) return;
    this.setData({ aiSwitching: true });
    aiApi
      .switchAnalysisModel(modelId)
      .then((data) => {
        const aiPresets = normalizeAnalysisPresets(data);
        this.setData({
          aiPresets,
          aiLoadingHint: buildAiLoadingHint(aiPresets),
        });
        dd.showToast({ type: 'success', content: '已切换分析模型', duration: 1500 });
        this.refreshAiStatus();
      })
      .catch((err) => {
        dd.showToast({ type: 'fail', content: getAiErrorMessage(err, '切换失败'), duration: 2500 });
      })
      .finally(() => this.setData({ aiSwitching: false }));
  },

  onRunStatsAi() {
    if (this.data.aiLoading) return;
    const reqId = Date.now();
    this._aiReqId = reqId;
    const { aiPresets } = this.data;
    this.setData({
      aiIdle: false,
      aiLoading: true,
      aiError: '',
      aiView: null,
      aiShowEmpty: false,
      aiLoadingHint: buildAiLoadingHint(aiPresets),
    });
    aiApi
      .postStatsAiInsights({})
      .then((data) => {
        if (this._aiReqId !== reqId || !this.data.aiModalVisible) return;
        const aiView = normalizeAiInsightsPayload(data);
        this.setData({
          aiView,
          aiLoading: false,
          aiShowEmpty: !aiView.hasContent,
        });
      })
      .catch((err) => {
        if (this._aiReqId !== reqId || !this.data.aiModalVisible) return;
        this.setData({
          aiLoading: false,
          aiError: getAiErrorMessage(err, 'AI 解读失败'),
          aiShowEmpty: false,
        });
      });
  },
});
