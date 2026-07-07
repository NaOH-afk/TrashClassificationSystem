const adminApi = require('../../../services/admin');
const { normalizeMajorClass } = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');

const CODE_PATTERN = /^[a-z][a-z0-9_]*$/;

const emptyForm = () => ({ name: '', code: '' });

Page({
  events: {
    onBack() {
      nav.exitAdminSubToHub();
    },
  },

  data: {
    list: [],
    loading: false,
    refreshing: false,
    loadError: '',
    showForm: false,
    editId: null,
    form: emptyForm(),
    submitting: false,
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    this.loadList();
  },

  loadList() {
    this.setData({ loading: true, loadError: '' });
    return adminApi
      .fetchMajorClasses()
      .then(({ items }) => {
        this.setData({
          list: items.map(normalizeMajorClass).filter(Boolean),
          loading: false,
        });
      })
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          loadError: getErrorMessage(err, '加载失败'),
        });
      });
  },

  onReload() {
    if (this.data.refreshing) return;
    this.setData({ refreshing: true });
    this.loadList()
      .then(() => {
        dd.showToast({ type: 'success', content: '刷新成功', duration: 1500 });
      })
      .catch(() => {})
      .finally(() => this.setData({ refreshing: false }));
  },

  onShowAdd() {
    this.setData({
      showForm: true,
      editId: null,
      form: emptyForm(),
    });
  },

  onEdit(e) {
    const id = e.currentTarget.dataset.id;
    const item = this.data.list.find((x) => String(x.id) === String(id));
    if (!item) return;
    this.setData({
      showForm: true,
      editId: item.id,
      form: {
        name: item.name || '',
        code: item.code || '',
      },
    });
  },

  onModalCatch() {},

  onCancelForm() {
    this.setData({
      showForm: false,
      editId: null,
      form: emptyForm(),
    });
  },

  onFormInput(e) {
    const field = e.currentTarget.dataset.field;
    let value = (e.detail && e.detail.value) != null ? e.detail.value : '';
    if (field === 'code') {
      value = value.toLowerCase().replace(/[^a-z0-9_]/g, '');
    }
    this.setData({ [`form.${field}`]: value });
  },

  validateForm(form, isEdit) {
    const name = (form.name || '').trim();
    const code = (form.code || '').trim().toLowerCase();
    if (!name) {
      return '请输入大类名称';
    }
    if (!isEdit) {
      if (!code) {
        return '请输入英文编码';
      }
      if (!CODE_PATTERN.test(code)) {
        return '编码须以小写字母开头，仅可包含小写字母、数字和下划线';
      }
    }
    return '';
  },

  onSubmit() {
    const { form, submitting, editId } = this.data;
    if (submitting) return;

    const errMsg = this.validateForm(form, !!editId);
    if (errMsg) {
      dd.showToast({ type: 'fail', content: errMsg, duration: 2500 });
      return;
    }

    const name = form.name.trim();
    const code = form.code.trim().toLowerCase();

    this.setData({ submitting: true });
    const task = editId
      ? adminApi.updateMajorClass(editId, { name })
      : adminApi.createMajorClass({ name, code });

    task
      .then(() => {
        dd.showToast({
          type: 'success',
          content: editId ? '已更新' : '已创建',
          duration: 1500,
        });
        this.onCancelForm();
        return this.loadList();
      })
      .catch((err) => {
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, editId ? '更新失败' : '创建失败'),
          duration: 2500,
        });
      })
      .finally(() => this.setData({ submitting: false }));
  },
});
