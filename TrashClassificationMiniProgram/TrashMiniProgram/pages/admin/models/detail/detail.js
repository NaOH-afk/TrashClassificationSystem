const adminApi = require('../../../../services/admin');
const { normalizeModel, normalizeModelEvaluation } = require('../../../../utils/format');
const { getErrorMessage } = require('../../../../utils/response');
const nav = require('../../../../utils/nav');
const ROUTES = require('../../../../config/routes');

Page({
  events: {
    onBack() {
      nav.exitAdminSubToParent(ROUTES.ADMIN_MODELS);
    },
  },

  data: {
    modelId: '',
    loading: true,
    error: '',
    model: {},
    activating: false,
    evalLoading: false,
    showEvaluation: false,
    evalError: '',
    evaluation: null,
  },

  onLoad(query) {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    if (!query.id) {
      this.setData({ loading: false, error: '缺少模型 ID' });
      return;
    }
    this.setData({ modelId: query.id });
    this.loadDetail(query.id);
  },

  loadDetail(id) {
    this.setData({ loading: true, error: '' });
    adminApi
      .fetchModelDetail(id)
      .then((data) => {
        this.setData({
          loading: false,
          model: normalizeModel(data) || {},
        });
      })
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          error: getErrorMessage(err, '加载失败'),
        });
      });
  },

  onActivate() {
    const { modelId, model, activating } = this.data;
    if (activating || model.is_active) return;

    dd.confirm({
      title: '确认启用',
      content: '确定将该模型设为当前启用模型吗？',
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ activating: true });
        adminApi
          .activateModel(modelId)
          .then(() => {
            dd.showToast({ type: 'success', content: '模型已启用', duration: 1500 });
            this.loadDetail(modelId);
          })
          .catch((err) => {
            dd.showToast({
              type: 'fail',
              content: getErrorMessage(err, '切换失败'),
              duration: 2500,
            });
          })
          .finally(() => this.setData({ activating: false }));
      },
    });
  },

  onLoadEvaluation() {
    const { modelId, evalLoading } = this.data;
    if (evalLoading) return;

    this.setData({
      evalLoading: true,
      showEvaluation: true,
      evalError: '',
      evaluation: null,
    });

    adminApi
      .fetchModelEvaluation(modelId)
      .then((data) => {
        const evaluation = normalizeModelEvaluation(data);
        this.setData({
          evaluation,
          evalLoading: false,
          evalError: evaluation.hasData ? '' : '暂无评估数据',
        });
      })
      .catch((err) => {
        this.setData({
          evalLoading: false,
          evalError: getErrorMessage(err, '加载评估失败'),
        });
      });
  },
});
