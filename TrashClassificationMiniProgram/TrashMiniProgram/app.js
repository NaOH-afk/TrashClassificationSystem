const storage = require('./utils/storage');
const auth = require('./utils/auth');

App({
  onLaunch() {
    console.info('App onLaunch');
    auth.healthCheck().then(
      (data) => console.info('[health] ok', data),
      (err) => {
        console.warn(
          '[health] 跳过（请确认后端已启动，且登录页选了正确的本机/局域网）',
          err && err.message
        );
      }
    );
  },

  globalData: {
    /** 从类别详情跳查询页时携带的大类筛选 code */
    searchFilterCode: '',
    isLoggedIn() {
      return storage.isLoggedIn();
    },
  },
});
