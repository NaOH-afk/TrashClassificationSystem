/**
 * 用户端仅有 categories 列表与 search，无 GET /categories/{id}/。
 * 详情数据由查询页跳转时通过 query 传入，避免 404 与控制台报错。
 */
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');
const { getMajorClassStyle } = require('../../../utils/category-colors');

function decodeQuery(val) {
  if (!val) return '';
  try {
    return decodeURIComponent(val);
  } catch (e) {
    return val;
  }
}

Page({
  data: {
    error: '',
    categoryId: '',
    name: '',
    majorClassName: '',
    majorClassCode: 'other',
    description: '',
    disposalTip: '',
    hasDescription: false,
    hasDisposalTip: false,
  },

  events: {
    onBack() {
      nav.exitDetailToSearch();
    },
  },

  onLoad(query) {
    if (!query.name && !query.id) {
      this.setData({ error: '缺少类别信息，请从查询页进入' });
      return;
    }

    const majorClassName = decodeQuery(query.major);
    const style = getMajorClassStyle(majorClassName);
    const majorClassCode = decodeQuery(query.code) || style.code;
    const description = decodeQuery(query.desc);
    const disposalTip = decodeQuery(query.tip);

    this.setData({
      categoryId: query.id || '',
      name: decodeQuery(query.name) || `类别 #${query.id || ''}`,
      majorClassName: majorClassName || style.label || '',
      majorClassCode,
      description,
      disposalTip,
      hasDescription: Boolean(description && String(description).trim()),
      hasDisposalTip: Boolean(disposalTip && String(disposalTip).trim()),
      error: query.name ? '' : '请从查询列表点击进入详情',
    });
  },

  onMoreSameCategory() {
    const { majorClassCode } = this.data;
    if (!majorClassCode || majorClassCode === 'other') {
      nav.switchTab(ROUTES.TAB_SEARCH);
      return;
    }
    const app = getApp();
    app.globalData.searchFilterCode = majorClassCode;
    nav.switchTab(ROUTES.TAB_SEARCH);
  },
});
