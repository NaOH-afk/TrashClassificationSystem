const adminApi = require('../../../services/admin');
const { normalizeAdminCategory, normalizeMajorClass, sortAdminCategories } = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');

const emptyForm = () => ({
  major_class_id: '',
  name: '',
  code: '',
  description: '',
  disposal_tip: '',
  is_active: true,
});

function patchCategoryItem(item, patch) {
  if (!item) return item;
  const next = { ...item, ...patch };
  if (patch.is_active !== undefined) {
    next.is_active = patch.is_active;
    next.activeText = patch.is_active ? '启用' : '已停用';
  }
  return next;
}

Page({
  events: {
    onBack() {
      nav.exitAdminSubToHub();
    },
  },

  data: {
    list: [],
    displayList: [],
    filterKeyword: '',
    majors: [],
    majorNames: [],
    majorIndex: 0,
    loading: false,
    refreshing: false,
    loadError: '',
    showForm: false,
    editId: null,
    form: emptyForm(),
    submitting: false,
    togglingId: null,
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    this.loadMajors().then(() => this.loadList());
  },

  loadMajors() {
    return adminApi.fetchMajorClasses().then(({ items }) => {
      const majors = items.map(normalizeMajorClass).filter(Boolean);
      const majorNames = majors.map((m) => `${m.name} (${m.code})`);
      this.setData({
        majors,
        majorNames,
        majorIndex: 0,
      });
      if (majors.length && !this.data.form.major_class_id) {
        this.setData({ 'form.major_class_id': majors[0].id });
      }
    });
  },

  buildDisplayList(list, keyword) {
    const kw = (keyword != null ? keyword : this.data.filterKeyword || '').trim().toLowerCase();
    if (!kw) return list;
    return list.filter((item) => {
      const name = String(item.name || '').toLowerCase();
      const code = String(item.code || '').toLowerCase();
      const major = String(item.majorClassName || '').toLowerCase();
      const idStr = String(item.id || '');
      return (
        name.indexOf(kw) >= 0 ||
        code.indexOf(kw) >= 0 ||
        major.indexOf(kw) >= 0 ||
        idStr === kw
      );
    });
  },

  applyFilter(keyword) {
    const displayList = this.buildDisplayList(this.data.list, keyword);
    this.setData({ displayList });
  },

  patchListsById(id, patch) {
    const list = this.data.list.map((item) =>
      String(item.id) === String(id) ? patchCategoryItem(item, patch) : item
    );
    const displayList = this.buildDisplayList(list, this.data.filterKeyword);
    this.setData({ list, displayList });
  },

  loadList() {
    this.setData({ loading: true, loadError: '' });
    return adminApi
      .fetchAdminCategories()
      .then(({ items }) => {
        const list = sortAdminCategories(
          items.map(normalizeAdminCategory).filter(Boolean)
        );
        const displayList = this.buildDisplayList(list, this.data.filterKeyword);
        this.setData({ list, displayList, loading: false });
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

  onFilterInput(e) {
    const value = (e.detail && e.detail.value) != null ? e.detail.value : '';
    const displayList = this.buildDisplayList(this.data.list, value);
    this.setData({ filterKeyword: value, displayList });
  },

  onFilterConfirm(e) {
    const value = (e.detail && e.detail.value) != null ? e.detail.value : this.data.filterKeyword;
    const displayList = this.buildDisplayList(this.data.list, value);
    this.setData({ filterKeyword: value, displayList });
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
    const { majors } = this.data;
    const form = emptyForm();
    if (majors[0]) {
      form.major_class_id = majors[0].id;
    }
    this.setData({
      showForm: true,
      editId: null,
      form,
      majorIndex: 0,
    });
  },

  onEdit(e) {
    const id = e.currentTarget.dataset.id;
    const item = this.data.list.find((x) => String(x.id) === String(id));
    if (!item) return;
    const majorIndex = this.data.majors.findIndex(
      (m) => String(m.id) === String(item.major_class_id)
    );
    this.setData({
      showForm: true,
      editId: item.id,
      majorIndex: majorIndex >= 0 ? majorIndex : 0,
      form: {
        major_class_id: item.major_class_id,
        name: item.name,
        code: item.code,
        description: item.description,
        disposal_tip: item.disposal_tip,
        is_active: item.is_active,
      },
    });
  },

  onModalCatch() {},

  onCancelForm() {
    this.setData({ showForm: false, editId: null, form: emptyForm() });
  },

  onFormInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: e.detail.value });
  },

  onMajorPick(e) {
    const index = Number(e.detail.value);
    const major = this.data.majors[index];
    this.setData({
      majorIndex: index,
      'form.major_class_id': major ? major.id : '',
    });
  },

  onActiveChange(e) {
    this.setData({ 'form.is_active': e.detail.value });
  },

  onToggleActive(e) {
    const id = e.currentTarget.dataset.id;
    const item = this.data.list.find((x) => String(x.id) === String(id));
    if (!item || this.data.togglingId) return;

    const nextActive = !!(e.detail && e.detail.value);
    const prevActive = item.is_active;

    if (nextActive === prevActive) return;

    this.setData({ togglingId: id });
    this.patchListsById(id, { is_active: nextActive });

    adminApi
      .updateCategory(id, { is_active: nextActive })
      .then(() => {
        dd.showToast({
          type: 'success',
          content: nextActive ? '已启用' : '已停用',
          duration: 1500,
        });
      })
      .catch((err) => {
        this.patchListsById(id, { is_active: prevActive });
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '状态更新失败'),
          duration: 2500,
        });
      })
      .finally(() => {
        this.setData({ togglingId: null });
      });
  },

  onSubmit() {
    const { editId, form, submitting, majors } = this.data;
    if (submitting) return;

    if (!editId) {
      if (!form.major_class_id && majors[0]) {
        form.major_class_id = majors[0].id;
      }
      if (!form.name || !form.code) {
        dd.showToast({ type: 'fail', content: '请填写名称与 code', duration: 2000 });
        return;
      }
    }

    this.setData({ submitting: true });
    const task = editId
      ? adminApi.updateCategory(editId, {
          major_class_id: form.major_class_id,
          name: form.name,
          code: form.code,
          description: form.description,
          disposal_tip: form.disposal_tip,
          is_active: form.is_active,
        })
      : adminApi.createCategory({
          major_class_id: Number(form.major_class_id) || form.major_class_id,
          name: form.name,
          code: form.code,
          description: form.description || '',
          disposal_tip: form.disposal_tip || '',
          is_active: form.is_active !== false,
        });

    task
      .then(() => {
        dd.showToast({ type: 'success', content: editId ? '已更新' : '已创建', duration: 1500 });
        this.onCancelForm();
        this.loadList();
      })
      .catch((err) => {
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '保存失败'),
          duration: 2500,
        });
      })
      .finally(() => this.setData({ submitting: false }));
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id;
    const name = e.currentTarget.dataset.name;
    dd.confirm({
      title: '确认删除',
      content: '确定删除该细分类吗？删除后无法恢复',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        adminApi
          .deleteCategory(id)
          .then(() => {
            dd.showToast({ type: 'success', content: '已删除', duration: 1500 });
            this.loadList();
          })
          .catch((err) => {
            dd.showToast({
              type: 'fail',
              content: getErrorMessage(err, '删除失败'),
              duration: 2500,
            });
          });
      },
    });
  },
});
