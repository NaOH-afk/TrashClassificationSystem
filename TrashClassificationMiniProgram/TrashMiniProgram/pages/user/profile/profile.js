const auth = require('../../../utils/auth');
const storage = require('../../../utils/storage');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');
const { APP_VERSION } = require('../../../utils/config');

function formatRoleLabel(user) {
  if (!user) return '普通用户';
  if (user.is_superuser) return '超级管理员';
  if (user.is_staff) return '管理员';
  const raw = user.role ? String(user.role).trim().toLowerCase() : '';
  const map = {
    admin: '管理员',
    administrator: '管理员',
    staff: '管理员',
    superuser: '超级管理员',
    user: '普通用户',
  };
  if (map[raw]) return map[raw];
  if (user.role) return String(user.role);
  return '普通用户';
}

Page({
  data: {
    loggedIn: false,
    username: '',
    email: '',
    role: '',
    showAdmin: false,
    meLoading: false,
    meError: '',
    appVersion: APP_VERSION,
  },

  onShow() {
    const loggedIn = nav.isLoggedIn();
    if (!loggedIn) {
      this.setData({
        loggedIn: false,
        username: '',
        email: '',
        role: '',
        showAdmin: false,
        meLoading: false,
        meError: '',
      });
      return;
    }
    this.applyUser(auth.getCachedUser() || { username: storage.get(storage.KEYS.USERNAME) });
    this.setData({ loggedIn: true, meLoading: true, meError: '' });
    auth
      .fetchMe()
      .then((user) => this.applyUser(user))
      .catch((err) => {
        const status = err && err.status;
        if (status === 401) {
          this.setData({ meError: '登录已过期，请重新登录' });
          return;
        }
        this.setData({
          meError: (err && err.message) || '获取用户信息失败',
        });
      })
      .finally(() => this.setData({ meLoading: false }));
  },

  applyUser(user) {
    if (!user) return;
    const role = formatRoleLabel(user);

    this.setData({
      username: user.username || storage.get(storage.KEYS.USERNAME) || '用户',
      email: user.email || '',
      role,
      showAdmin: auth.isAdminUser(user),
    });
  },

  onGoLogin() {
    nav.goLogin();
  },

  onGoRecords() {
    nav.switchTab(ROUTES.TAB_RECORDS);
  },

  onHelp() {
    dd.confirm({
      title: '使用帮助',
      content:
        '1. 首页：拍照或上传图片，进行垃圾分类识别\n2. 查询：搜索垃圾名称，查看所属大类\n3. 历史：查看过往识别记录，支持删除\n4. 接口环境：在登录页可切换局域网/本机地址',
      confirmButtonText: '知道了',
      showCancel: false,
    });
  },

  onAdminHub() {
    if (!this.data.showAdmin) {
      dd.showToast({ type: 'none', content: '当前账号无管理权限', duration: 2000 });
      return;
    }
    nav.openAdminFromProfile();
  },

  onEnvSettings() {
    dd.showToast({
      type: 'none',
      content: '接口环境在登录页切换（局域网/本机）',
      duration: 2500,
    });
  },

  onLogout() {
    dd.confirm({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        auth.logout();
        this.setData({
          loggedIn: false,
          username: '',
          email: '',
          role: '',
          showAdmin: false,
          meError: '',
        });
        dd.showToast({ type: 'success', content: '已退出', duration: 1500 });
      },
    });
  },
});
