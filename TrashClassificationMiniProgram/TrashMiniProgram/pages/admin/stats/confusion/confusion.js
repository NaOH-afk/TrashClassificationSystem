const statsApi = require('../../../../services/stats');
const { normalizeConfusionMatrix } = require('../../../../utils/format');
const { getErrorMessage } = require('../../../../utils/response');
const nav = require('../../../../utils/nav');
const ROUTES = require('../../../../config/routes');

Page({
  events: {
    onBack() {
      nav.exitAdminSubToParent(ROUTES.ADMIN_STATS);
    },
  },

  data: {
    loading: true,
    error: '',
    colLabels: [],
    rows: [],
    maxVal: 0,
    modelName: '',
    footerText: '',
    highlightDiag: true,
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    this.loadMatrix();
  },

  loadMatrix() {
    this.setData({ loading: true, error: '' });
    statsApi
      .fetchConfusionMatrix()
      .then((data) => {
        const matrix = normalizeConfusionMatrix(data);
        if (!matrix.hasData) {
          this.setData({
            loading: false,
            error: '暂无混淆矩阵数据',
          });
          return;
        }
        this.setData({
          loading: false,
          colLabels: matrix.colLabels,
          rows: matrix.rows,
          maxVal: matrix.maxVal,
          modelName: matrix.modelName,
          footerText: matrix.footerText,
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

  onToggleDiag() {
    this.setData({ highlightDiag: !this.data.highlightDiag });
  },

  onCellTap(e) {
    const detail = e.currentTarget.dataset.detail;
    if (!detail) return;
    dd.alert({
      title: '预测详情',
      content: detail,
      buttonText: '知道了',
    });
  },
});
