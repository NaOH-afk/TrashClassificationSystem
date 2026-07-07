/**
 * 路由常量 — 全项目跳转只引用此文件，避免路径散落导致改页困难
 */
module.exports = {
  LOGIN: '/pages/login/login',
  REGISTER: '/pages/register/register',

  // 用户端 Tab（底部栏固定四项，顺序与 app.json tabBar 一致）
  TAB_HOME: '/pages/user/home/home',
  TAB_SEARCH: '/pages/user/search/search',
  TAB_RECORDS: '/pages/user/records/records',
  TAB_PROFILE: '/pages/user/profile/profile',

  // 用户端子页面（navigateTo，不在 Tab 栏）
  RECOGNIZE: '/pages/recognize/index/index',
  RECOGNIZE_RESULT: '/pages/recognize/result/result',
  CATEGORY_DETAIL: '/pages/category/detail/detail',
  RECORD_DETAIL: '/pages/record/detail/detail',

  // 管理端（从「我的」进入 hub，再进各子模块）
  ADMIN_HUB: '/pages/admin/hub/hub',
  ADMIN_CATEGORIES: '/pages/admin/categories/categories',
  ADMIN_MAJOR_CLASSES: '/pages/admin/major-classes/major-classes',
  ADMIN_SAMPLES: '/pages/admin/samples/samples',
  ADMIN_SAMPLE_DETAIL: '/pages/admin/samples/detail/detail',
  ADMIN_MODELS: '/pages/admin/models/models',
  ADMIN_MODEL_DETAIL: '/pages/admin/models/detail/detail',
  ADMIN_STATS: '/pages/admin/stats/stats',
  ADMIN_STATS_CONFUSION: '/pages/admin/stats/confusion/confusion',
};
