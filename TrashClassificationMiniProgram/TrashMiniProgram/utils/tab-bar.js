const ROUTES = require('../config/routes');

const MAIN_TAB_ROUTES = [
  ROUTES.TAB_HOME,
  ROUTES.TAB_SEARCH,
  ROUTES.TAB_RECORDS,
  ROUTES.TAB_PROFILE,
];

/** 四大主页面切换：reLaunch 清栈，避免钉钉 switchTab + 返回白屏 */
function switchMainTab(route) {
  dd.reLaunch({ url: route });
}

function isMainTabRoute(route) {
  return MAIN_TAB_ROUTES.indexOf(route) >= 0;
}

module.exports = { switchMainTab, isMainTabRoute, MAIN_TAB_ROUTES };
