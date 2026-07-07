const auth = require('../../utils/auth');
const nav = require('../../utils/nav');

Page({
  data: {
    username: '',
    email: '',
    password: '',
    passwordConfirm: '',
    loading: false,
    showPassword: false,
    showPasswordConfirm: false,
  },

  onFieldInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [field]: e.detail.value });
  },

  onTogglePassword() {
    this.setData({ showPassword: !this.data.showPassword });
  },

  onTogglePasswordConfirm() {
    this.setData({ showPasswordConfirm: !this.data.showPasswordConfirm });
  },

  onRegister() {
    const { username, email, password, passwordConfirm, loading } = this.data;
    if (loading) return;

    const name = (username || '').trim();
    if (!name || !email || !password) {
      dd.showToast({ type: 'fail', content: '请填写完整信息', duration: 2000 });
      return;
    }
    if (password !== passwordConfirm) {
      dd.showToast({ type: 'fail', content: '两次密码不一致', duration: 2000 });
      return;
    }

    this.setData({ loading: true });
    auth
      .register({
        username: name,
        email,
        password,
        password_confirm: passwordConfirm,
      })
      .then(() => {
        dd.showToast({ type: 'success', content: '注册成功，请登录', duration: 2000 });
        setTimeout(() => nav.navigateTo(nav.ROUTES.LOGIN), 500);
      })
      .catch((err) => {
        dd.showToast({
          type: 'fail',
          content: (err && err.message) || '注册失败',
          duration: 2500,
        });
      })
      .finally(() => this.setData({ loading: false }));
  },

  onGoLogin() {
    dd.navigateBack();
  },
});
