const { ADMIN_MENU, getModules } = require('../../../config/modules');
const nav = require('../../../utils/nav');
const auth = require('../../../utils/auth');

const MENU_ICONS = {
  'admin-categories': 'list',
  'admin-major-classes': 'grid',
  'admin-samples': 'file',
  'admin-models': 'model',
  'admin-stats': 'chart',
};

Page({
  data: {
    menus: [],
  },

  events: {
    onBack() {
      nav.exitAdminToProfile();
    },
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    if (!auth.isAdminUser(auth.getCachedUser())) {
      dd.showToast({ type: 'none', content: '当前账号无管理权限', duration: 2000 });
      setTimeout(() => nav.exitAdminToProfile(), 400);
      return;
    }

    const menus = getModules(ADMIN_MENU).map((m, index) => ({
      id: m.id,
      title: m.title,
      desc: m.desc,
      route: m.route,
      icon: MENU_ICONS[m.id] || 'list',
      wide: index === ADMIN_MENU.length - 1,
    }));
    this.setData({ menus });
  },

  onMenuTap(e) {
    const { route } = e.currentTarget.dataset;
    if (route) nav.openAdminSubPage(route);
  },
});
