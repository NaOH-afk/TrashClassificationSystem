const API = require('./api');
const ROUTES = require('./routes');

/**
 * 功能模块注册表 — UI 宫格/入口只引用 moduleId，勿在页面里硬编码文案与路径
 */
const MODULES = {
  // ---------- 用户端 Tab ----------
  'tab-home': {
    id: 'tab-home',
    title: '首页',
    tab: true,
    route: ROUTES.TAB_HOME,
  },
  'tab-search': {
    id: 'tab-search',
    title: '查询',
    tab: true,
    route: ROUTES.TAB_SEARCH,
    apis: [`GET ${API.user.categories}`, `GET ${API.user.categoriesSearch}?q=`],
  },
  'tab-records': {
    id: 'tab-records',
    title: '历史',
    tab: true,
    route: ROUTES.TAB_RECORDS,
    needAuth: true,
    apis: [`GET ${API.user.records}`, `GET ${API.user.recordDetail('{id}')}`],
  },
  'tab-profile': {
    id: 'tab-profile',
    title: '我的',
    tab: true,
    route: ROUTES.TAB_PROFILE,
    apis: [`GET ${API.auth.me}`],
  },

  // ---------- 首页固定操作区（位置固定：上拍照、下相册）----------
  'action-camera': {
    id: 'action-camera',
    title: '拍照识别',
    desc: '调用相机拍摄后识别',
    route: ROUTES.RECOGNIZE,
    query: { source: 'camera' },
    apis: [`POST ${API.user.recognize}`],
  },
  'action-album': {
    id: 'action-album',
    title: '相册识别',
    desc: '从相册选择图片识别',
    route: ROUTES.RECOGNIZE,
    query: { source: 'upload' },
    apis: [`POST ${API.user.recognize}`],
  },

  // ---------- 识别子流程 ----------
  recognize: {
    id: 'recognize',
    title: '垃圾识别',
    route: ROUTES.RECOGNIZE,
    apis: [`POST ${API.user.recognize}（Mock 可不登录）`],
  },
  'recognize-result': {
    id: 'recognize-result',
    title: '识别结果',
    route: ROUTES.RECOGNIZE_RESULT,
  },
  'category-detail': {
    id: 'category-detail',
    title: '类别详情',
    route: ROUTES.CATEGORY_DETAIL,
  },
  'record-detail': {
    id: 'record-detail',
    title: '记录详情',
    route: ROUTES.RECORD_DETAIL,
    needAuth: true,
    apis: [`GET ${API.user.recordDetail('{id}')}`],
  },

  // ---------- 管理端 hub 宫格（顺序即界面展示顺序，勿随意打乱）----------
  'admin-hub': {
    id: 'admin-hub',
    title: '管理后台',
    route: ROUTES.ADMIN_HUB,
  },
  'admin-categories': {
    id: 'admin-categories',
    title: '细分类管理',
    desc: '增删改查细分类',
    route: ROUTES.ADMIN_CATEGORIES,
    admin: true,
    apis: [
      `GET ${API.admin.categories}`,
      `POST ${API.admin.categories}`,
      `PATCH ${API.admin.categoryDetail('{id}')}`,
      `DELETE ${API.admin.categoryDetail('{id}')}`,
    ],
  },
  'admin-major-classes': {
    id: 'admin-major-classes',
    title: '四大类管理',
    desc: '新增与查询四大类',
    route: ROUTES.ADMIN_MAJOR_CLASSES,
    admin: true,
    apis: [`GET ${API.admin.majorClasses}`, `POST ${API.admin.majorClasses}`],
  },
  'admin-samples': {
    id: 'admin-samples',
    title: '样本管理',
    desc: '列表、导入、改标签、删除',
    route: ROUTES.ADMIN_SAMPLES,
    admin: true,
    apis: [
      `GET ${API.admin.samples}`,
      `POST ${API.admin.samplesImport}`,
      `GET ${API.admin.samplesStats}`,
      `PATCH ${API.admin.sampleDetail('{id}')}`,
      `DELETE ${API.admin.sampleDetail('{id}')}`,
    ],
  },
  'admin-models': {
    id: 'admin-models',
    title: '模型管理',
    desc: '列表、启用、评估、AI 分析/对比',
    route: ROUTES.ADMIN_MODELS,
    admin: true,
    apis: [
      `GET ${API.admin.models}`,
      `POST ${API.admin.modelActivate('{id}')}`,
      `GET ${API.admin.modelEvaluation('{id}')}`,
      `POST ${API.admin.aiModelInsights}`,
      `GET ${API.admin.aiAnalysisModels}`,
    ],
  },
  'admin-stats': {
    id: 'admin-stats',
    title: '数据统计',
    desc: '分布/趋势/准确率/混淆矩阵/AI 解读',
    route: ROUTES.ADMIN_STATS,
    admin: true,
    apis: [
      `GET ${API.stats.classDistribution}`,
      `GET ${API.stats.recognitionTrend}?granularity=day`,
      `GET ${API.stats.modelAccuracy}`,
      `GET ${API.stats.confusionMatrix}`,
      `GET ${API.stats.topClasses}?n=5`,
      `POST ${API.stats.aiInsights}`,
      `GET ${API.admin.aiStatus}`,
      `POST ${API.admin.aiModelInsights}`,
    ],
  },
};

/** 首页两个主按钮 — 固定顺序 */
const HOME_ACTIONS = ['action-camera', 'action-album'];

/** 管理端宫格 — 固定 2×2 + 底部通栏 */
const ADMIN_MENU = [
  'admin-categories',
  'admin-major-classes',
  'admin-samples',
  'admin-models',
  'admin-stats',
];

function getModule(id) {
  return MODULES[id] || null;
}

function getModules(ids) {
  return ids.map((id) => MODULES[id]).filter(Boolean);
}

module.exports = {
  MODULES,
  HOME_ACTIONS,
  ADMIN_MENU,
  getModule,
  getModules,
};
