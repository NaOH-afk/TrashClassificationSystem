const { HOME_ACTIONS, getModules } = require('../../../config/modules');
const userApi = require('../../../services/user');
const { normalizeRecord } = require('../../../utils/format');
const { isDevMode } = require('../../../utils/config');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');

const KNOWLEDGE_TIPS = [
  {
    title: '可回收物包括哪些？',
    desc: '纸张、塑料、玻璃、金属、织物等可资源化利用的废弃物。',
  },
  {
    title: '厨余垃圾怎么扔？',
    desc: '剩菜剩饭、果皮、茶叶渣等易腐生物质，投放前尽量沥干水分。',
  },
  {
    title: '有害垃圾要单独收',
    desc: '电池、灯管、药品、油漆等含有害物质，需投放到专用回收点。',
  },
  {
    title: '其他垃圾指什么？',
    desc: '除可回收、厨余、有害以外的难以分类的生活废弃物。',
  },
];

Page({
  data: {
    actions: [],
    isDevMode: isDevMode(),
    knowledgeTip: KNOWLEDGE_TIPS[0],
    loggedIn: false,
    recentList: [],
    recentLoading: false,
    loadingActionId: '',
  },

  onLoad() {
    if (!nav.isLoggedIn()) {
      nav.reLaunch(ROUTES.LOGIN);
      return;
    }
    const actions = getModules(HOME_ACTIONS).map((m) => ({
      id: m.id,
      title: m.title,
      desc: m.desc,
      route: m.route,
      query: m.query,
    }));
    const tipIndex = new Date().getDate() % KNOWLEDGE_TIPS.length;
    this.setData({
      actions,
      knowledgeTip: KNOWLEDGE_TIPS[tipIndex],
    });
  },

  onShow() {
    if (!nav.isLoggedIn()) return;
    const loggedIn = true;
    this.setData({ loggedIn });
    if (loggedIn) {
      this.loadRecentRecords();
    } else {
      this.setData({ recentList: [], recentLoading: false });
    }
  },

  loadRecentRecords() {
    this.setData({ recentLoading: true });
    userApi
      .fetchRecords(1, 3)
      .then(({ items }) => {
        const recentList = (items || [])
          .map(normalizeRecord)
          .filter(Boolean);
        this.setData({ recentList, recentLoading: false });
      })
      .catch(() => {
        this.setData({ recentList: [], recentLoading: false });
      });
  },

  onActionTap(e) {
    const { id } = e.currentTarget.dataset;
    if (this.data.loadingActionId) return;
    const action = this.data.actions.find((a) => a.id === id);
    if (!action) return;

    this.setData({ loadingActionId: id });
    dd.showLoading({ content: '正在打开…' });

    setTimeout(() => {
      dd.hideLoading();
      nav.navigateTo(action.route, action.query);
      this.setData({ loadingActionId: '' });
    }, 280);
  },

  onKnowledgeTap() {
    nav.switchTab(ROUTES.TAB_SEARCH);
  },

  onQuickRecognize() {
    const camera = this.data.actions.find((a) => a.id === 'action-camera');
    if (camera) {
      nav.navigateTo(camera.route, camera.query);
    }
  },

  onRecentTap(e) {
    const { id } = e.currentTarget.dataset;
    if (!id) return;
    nav.openRecordDetail({ id, from: 'home' });
  },

  onGoRecords() {
    nav.switchTab(ROUTES.TAB_RECORDS);
  },

  onGoLogin() {
    nav.goLogin();
  },
});
