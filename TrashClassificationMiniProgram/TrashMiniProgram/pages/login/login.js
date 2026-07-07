const auth = require('../../utils/auth');
const storage = require('../../utils/storage');
const { getBaseEnv, setBaseEnv } = require('../../utils/config');
const nav = require('../../utils/nav');

function loadRememberedCredentials() {
  const remember = storage.get(storage.KEYS.REMEMBER_PASSWORD);
  if (!remember) {
    return { rememberPassword: false, username: '', password: '' };
  }
  return {
    rememberPassword: true,
    username: storage.get(storage.KEYS.REMEMBER_USERNAME) || '',
    password: storage.get(storage.KEYS.SAVED_PASSWORD) || '',
  };
}

function saveRememberedCredentials(remember, username, password) {
  if (remember) {
    storage.set(storage.KEYS.REMEMBER_PASSWORD, true);
    storage.set(storage.KEYS.REMEMBER_USERNAME, username);
    storage.set(storage.KEYS.SAVED_PASSWORD, password);
  } else {
    storage.remove(storage.KEYS.REMEMBER_PASSWORD);
    storage.remove(storage.KEYS.REMEMBER_USERNAME);
    storage.remove(storage.KEYS.SAVED_PASSWORD);
  }
}

Page({
  data: {
    username: '',
    password: '',
    loading: false,
    baseEnv: 'lan',
    showPassword: false,
    rememberPassword: false,
    envTipExpanded: false,
  },

  onLoad() {
    if (storage.isLoggedIn()) {
      nav.afterLogin();
      return;
    }
    const remembered = loadRememberedCredentials();
    this.setData({
      baseEnv: getBaseEnv(),
      username: remembered.username,
      password: remembered.password,
      rememberPassword: remembered.rememberPassword,
    });
  },

  onFieldInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [field]: e.detail.value });
  },

  onTogglePassword() {
    this.setData({ showPassword: !this.data.showPassword });
  },

  onRememberChange(e) {
    const values = e.detail.value || [];
    const rememberPassword = values.indexOf('remember') >= 0;
    this.setData({ rememberPassword });
    if (!rememberPassword) {
      saveRememberedCredentials(false);
    }
  },

  onToggleEnvTip() {
    this.setData({ envTipExpanded: !this.data.envTipExpanded });
  },

  onEnvChange(e) {
    const baseEnv = e.detail.value;
    setBaseEnv(baseEnv);
    this.setData({ baseEnv });
  },

  onGoRegister() {
    dd.navigateTo({ url: '/pages/register/register' });
  },

  onLogin() {
    const { username, password, loading, rememberPassword } = this.data;
    if (loading) return;

    const name = (username || '').trim();
    if (!name) {
      dd.showToast({ type: 'fail', content: '请输入用户名', duration: 2000 });
      return;
    }
    if (!password) {
      dd.showToast({ type: 'fail', content: '请输入密码', duration: 2000 });
      return;
    }

    this.setData({ loading: true });
    auth
      .login(name, password)
      .then(() => {
        saveRememberedCredentials(rememberPassword, name, password);
        dd.showToast({ type: 'success', content: '登录成功', duration: 1500 });
        setTimeout(() => {
          nav.afterLogin();
        }, 400);
      })
      .catch((err) => {
        const msg = (err && err.message) || '用户名或密码错误';
        dd.showToast({ type: 'fail', content: msg, duration: 2500 });
        console.error('login error', err);
      })
      .finally(() => {
        this.setData({ loading: false });
      });
  },
});
