const ROUTES = require('../config/routes');
const { switchMainTab, isMainTabRoute } = require('./tab-bar');
const storage = require('./storage');
const auth = require('./auth');

function buildUrl(path, query) {
  if (!query || !Object.keys(query).length) return path;
  const qs = Object.keys(query)
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(query[k])}`)
    .join('&');
  return `${path}?${qs}`;
}

function switchTab(route) {
  if (isMainTabRoute(route)) {
    switchMainTab(route);
    return;
  }
  dd.reLaunch({ url: route });
}

function navigateTo(route, query) {
  dd.navigateTo({ url: buildUrl(route, query) });
}

function reLaunch(route) {
  dd.reLaunch({ url: route });
}

function goLogin() {
  reLaunch(ROUTES.LOGIN);
}

function afterLogin() {
  reLaunch(ROUTES.TAB_HOME);
}

function isLoggedIn() {
  return storage.isLoggedIn();
}

function guardAuth(showToast = true) {
  if (isLoggedIn()) return true;
  if (showToast) {
    dd.showToast({ type: 'none', content: '请先登录', duration: 2000 });
  }
  return false;
}

function normalizePageRoute(route) {
  if (!route) return '';
  return String(route).replace(/^\//, '');
}

/**
 * 返回到栈内已有的目标页；找不到则 reLaunch。
 * 用于从管理后台回到「我的」，避免 Tab 使用 reLaunch 后栈里残留首页导致需按两次返回。
 */
function navigateBackToRoute(targetRoute) {
  const target = normalizePageRoute(targetRoute);
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (pages.length <= 1) {
    reLaunch(targetRoute);
    return;
  }

  for (let i = pages.length - 2; i >= 0; i -= 1) {
    const r = normalizePageRoute(pages[i].route);
    if (r === target) {
      dd.navigateBack({ delta: pages.length - 1 - i });
      return;
    }
  }

  reLaunch(targetRoute);
}

function backToTabProfile() {
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
  const profileRoute = normalizePageRoute(ROUTES.TAB_PROFILE);

  if (pages.length > 1) {
    for (let i = pages.length - 2; i >= 0; i -= 1) {
      if (normalizePageRoute(pages[i].route) === profileRoute) {
        dd.navigateBack({ delta: pages.length - 1 - i });
        return;
      }
    }
  }

  reLaunch(ROUTES.TAB_PROFILE);
}

/** 管理后台返回「我的」：延后 reLaunch，避免与系统默认 navigateBack 冲突 */
function exitAdminToProfile() {
  setTimeout(() => reLaunch(ROUTES.TAB_PROFILE), 0);
}

/** 管理子页返回 hub：栈内查找 hub，避免 [我的, hub, 子页] 需按两次返回 */
function exitAdminSubToHub() {
  setTimeout(() => navigateBackToRoute(ROUTES.ADMIN_HUB), 0);
}

/** 从「我的」进入管理后台：reLaunch 清栈，仅保留 hub */
function openAdminFromProfile() {
  const user = auth.getCachedUser();
  if (!auth.isAdminUser(user)) {
    dd.showToast({ type: 'none', content: '当前账号无管理权限', duration: 2000 });
    return;
  }

  reLaunch(ROUTES.ADMIN_HUB);
}

/**
 * 从 hub 进入子模块前整理页面栈，保证 [hub, 子页]，避免底部残留 Tab 页。
 */
function openAdminSubPage(route, query) {
  const hubRoute = normalizePageRoute(ROUTES.ADMIN_HUB);
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (!pages.length) {
    navigateTo(route, query);
    return;
  }

  const topIdx = pages.length - 1;
  const topRoute = normalizePageRoute(pages[topIdx].route);
  const hasDirtyBelow =
    pages.length > 1 &&
    pages.slice(0, topIdx).some((p) => normalizePageRoute(p.route) !== hubRoute);

  if (topRoute === hubRoute && !hasDirtyBelow) {
    navigateTo(route, query);
    return;
  }

  reLaunch(ROUTES.ADMIN_HUB);
  setTimeout(() => navigateTo(route, query), 80);
}

/**
 * 从管理子页再进二级页（如样本详情、混淆矩阵），保证 [父页, 子页]。
 */
function openAdminNestedPage(route, query, parentRoute) {
  const parentNorm = normalizePageRoute(parentRoute);
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (!pages.length) {
    navigateTo(route, query);
    return;
  }

  const topIdx = pages.length - 1;
  const topRoute = normalizePageRoute(pages[topIdx].route);
  const hasDirtyBelow =
    pages.length > 1 &&
    pages.slice(0, topIdx).some((p) => normalizePageRoute(p.route) !== parentNorm);

  if (topRoute === parentNorm && !hasDirtyBelow) {
    navigateTo(route, query);
    return;
  }

  reLaunch(parentRoute);
  setTimeout(() => navigateTo(route, query), 80);
}

/** 管理二级页返回上一级（如 混淆矩阵 → 数据统计） */
function exitAdminSubToParent(parentRoute) {
  setTimeout(() => navigateBackToRoute(parentRoute), 0);
}

/** 从查询页进入类别详情前整理页面栈 */
function openCategoryDetail(query) {
  const searchRoute = normalizePageRoute(ROUTES.TAB_SEARCH);
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (!pages.length) {
    navigateTo(ROUTES.CATEGORY_DETAIL, query);
    return;
  }

  const topIdx = pages.length - 1;
  const topRoute = normalizePageRoute(pages[topIdx].route);
  const hasDirtyBelow =
    pages.length > 1 &&
    pages.slice(0, topIdx).some((p) => normalizePageRoute(p.route) !== searchRoute);

  if (topRoute !== searchRoute || hasDirtyBelow) {
    reLaunch(ROUTES.TAB_SEARCH);
    setTimeout(() => navigateTo(ROUTES.CATEGORY_DETAIL, query), 80);
    return;
  }

  navigateTo(ROUTES.CATEGORY_DETAIL, query);
}

/** 类别详情返回查询页：延后执行，避免与系统默认返回冲突 */
function exitDetailToSearch() {
  setTimeout(() => navigateBackToRoute(ROUTES.TAB_SEARCH), 0);
}

const RECORD_RETURN_ROUTES = {
  records: ROUTES.TAB_RECORDS,
  home: ROUTES.TAB_HOME,
};

function resolveRecordReturnRoute(from) {
  return RECORD_RETURN_ROUTES[from] || ROUTES.TAB_RECORDS;
}

/** 进入识别记录详情前整理页面栈 */
function openRecordDetail(query) {
  const from = query.from || 'records';
  const payload = { ...query, from };

  if (from === 'result') {
    navigateTo(ROUTES.RECORD_DETAIL, payload);
    return;
  }

  const tabRoute = resolveRecordReturnRoute(from);
  const tabNorm = normalizePageRoute(tabRoute);
  const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];

  if (!pages.length) {
    navigateTo(ROUTES.RECORD_DETAIL, payload);
    return;
  }

  const topIdx = pages.length - 1;
  const topRoute = normalizePageRoute(pages[topIdx].route);
  const hasDirtyBelow =
    pages.length > 1 &&
    pages.slice(0, topIdx).some((p) => normalizePageRoute(p.route) !== tabNorm);

  if (topRoute !== tabNorm || hasDirtyBelow) {
    reLaunch(tabRoute);
    setTimeout(() => navigateTo(ROUTES.RECORD_DETAIL, payload), 80);
    return;
  }

  navigateTo(ROUTES.RECORD_DETAIL, payload);
}

/** 记录详情返回来源页 */
function exitRecordDetail(from) {
  if (from === 'result') {
    setTimeout(() => {
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
      if (pages.length > 1) {
        dd.navigateBack({ delta: 1 });
        return;
      }
      reLaunch(ROUTES.TAB_HOME);
    }, 0);
    return;
  }
  setTimeout(() => navigateBackToRoute(resolveRecordReturnRoute(from)), 0);
}

module.exports = {
  ROUTES,
  buildUrl,
  switchTab,
  navigateTo,
  reLaunch,
  goLogin,
  afterLogin,
  isLoggedIn,
  guardAuth,
  navigateBackToRoute,
  backToTabProfile,
  exitAdminToProfile,
  exitAdminSubToHub,
  openAdminFromProfile,
  openAdminSubPage,
  openAdminNestedPage,
  exitAdminSubToParent,
  openCategoryDetail,
  exitDetailToSearch,
  openRecordDetail,
  exitRecordDetail,
};
