const adminApi = require('../../../services/admin');
const aiApi = require('../../../services/ai');
const { normalizeModel } = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const {
  normalizeAiInsightsPayload,
  normalizeAnalysisPresets,
  formatAiStatusLine,
  buildAiLoadingHint,
  getAiErrorMessage,
} = require('../../../utils/ai-format');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');

const PAGE_SIZE = 20;

Page({
  events: {
    onBack() {
      nav.exitAdminSubToHub();
    },
  },

  data: {
    list: [],
    page: 1,
    hasMore: true,
    loading: false,
    loadingMore: false,
    refreshing: false,
    loadError: '',
    activatingId: '',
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
    compareModalVisible: false,
    compareNames: [],
    compareIds: [],
    compareIndexA: 0,
    compareIndexB: 1,
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    this.reloadList();
    this.refreshAiStatus();
  },

  reloadList() {
    this.setData({ page: 1, list: [], hasMore: true, loadError: '' });
    return this.loadList(true);
  },

  loadList(reset) {
    if (reset) {
      this.setData({ loading: true });
    } else if (!this.data.hasMore || this.data.loadingMore) {
      return Promise.resolve();
    } else {
      this.setData({ loadingMore: true });
    }

    const page = reset ? 1 : this.data.page;
    return adminApi
      .fetchModels(page, PAGE_SIZE)
      .then(({ items }) => {
        const rows = items.map(normalizeModel).filter(Boolean);
        const list = reset ? rows : this.data.list.concat(rows);
        this.setData({
          list,
          page: page + 1,
          hasMore: rows.length >= PAGE_SIZE,
          loading: false,
          loadingMore: false,
        });
      })
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          loadingMore: false,
          loadError: getErrorMessage(err, '加载失败'),
        });
      });
  },

  onReachBottom() {
    this.loadList(false);
  },

  onReload() {
    if (this.data.refreshing) return;
    this.setData({ refreshing: true });
    this.reloadList()
      .then(() => {
        dd.showToast({ type: 'success', content: '刷新成功', duration: 1500 });
      })
      .catch(() => {})
      .finally(() => this.setData({ refreshing: false }));
  },

  onViewEval(e) {
    const id = e.currentTarget.dataset.id;
    nav.openAdminNestedPage(ROUTES.ADMIN_MODEL_DETAIL, { id }, ROUTES.ADMIN_MODELS);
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

  onCloseCompareModal() {
    this.setData({ compareModalVisible: false });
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

  runModelAiInsights(body, title) {
    const reqId = Date.now();
    this._aiReqId = reqId;
    this._aiModalTitle = title || 'AI 分析';
    const { aiPresets } = this.data;
    this.setData({
      aiModalVisible: true,
      aiIdle: false,
      aiLoading: true,
      aiError: '',
      aiView: null,
      aiShowEmpty: false,
      aiLoadingHint: buildAiLoadingHint(aiPresets),
    });
    this.loadAiPresets().catch(() => {});
    aiApi
      .postModelAiInsights(body)
      .then((data) => {
        if (this._aiReqId !== reqId || !this.data.aiModalVisible) return;
        const view = normalizeAiInsightsPayload(data);
        if (this._aiModalTitle && !view.title) view.title = this._aiModalTitle;
        this.setData({
          aiView: view,
          aiLoading: false,
          aiShowEmpty: !view.hasContent,
        });
      })
      .catch((err) => {
        if (this._aiReqId !== reqId || !this.data.aiModalVisible) return;
        this.setData({
          aiLoading: false,
          aiError: getAiErrorMessage(err, 'AI 分析失败'),
          aiShowEmpty: false,
        });
      });
  },

  onModelAiAnalyze(e) {
    if (this.data.aiLoading) return;
    const id = e.currentTarget.dataset.id;
    const name = e.currentTarget.dataset.name || `模型 ${id}`;
    this.runModelAiInsights({ model_id: Number(id) }, `模型分析 · ${name}`);
  },

  onOpenCompareModal() {
    const { list } = this.data;
    if (list.length < 2) {
      dd.showToast({ type: 'none', content: '至少需要 2 个模型才能对比', duration: 2000 });
      return;
    }
    const compareNames = list.map((m) => `${m.name} (ID ${m.id})`);
    const compareIds = list.map((m) => m.id);
    this.setData({
      compareModalVisible: true,
      compareNames,
      compareIds,
      compareIndexA: 0,
      compareIndexB: Math.min(1, list.length - 1),
    });
  },

  onComparePickerA(e) {
    this.setData({ compareIndexA: Number(e.detail.value) || 0 });
  },

  onComparePickerB(e) {
    this.setData({ compareIndexB: Number(e.detail.value) || 0 });
  },

  onRunCompareAi() {
    const { compareIds, compareIndexA, compareIndexB, compareNames } = this.data;
    const idA = compareIds[compareIndexA];
    const idB = compareIds[compareIndexB];
    if (!idA || !idB) {
      dd.showToast({ type: 'none', content: '请选择两个模型', duration: 2000 });
      return;
    }
    if (String(idA) === String(idB)) {
      dd.showToast({ type: 'none', content: '请选择两个不同的模型', duration: 2000 });
      return;
    }
    this.setData({ compareModalVisible: false });
    const title = `对比 · ${compareNames[compareIndexA]} vs ${compareNames[compareIndexB]}`;
    this.runModelAiInsights(
      { model_id: Number(idA), compare_model_id: Number(idB) },
      title,
    );
  },

  onToggleActive(e) {
    const id = e.currentTarget.dataset.id;
    const { list, activatingId } = this.data;
    if (activatingId) return;

    const item = list.find((m) => String(m.id) === String(id));
    if (!item || item.is_active) return;

    dd.confirm({
      title: '启用模型',
      content: `确定将「${item.name}」设为当前启用？其他模型将变为未启用。`,
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ activatingId: id });
        adminApi
          .activateModel(id)
          .then(() => {
            dd.showToast({ type: 'success', content: '已切换启用', duration: 1500 });
            this.reloadList();
          })
          .catch((err) => {
            dd.showToast({
              type: 'fail',
              content: getErrorMessage(err, '切换失败'),
              duration: 2500,
            });
          })
          .finally(() => this.setData({ activatingId: '' }));
      },
    });
  },
});
