const userApi = require('../../../services/user');
const { normalizeRecord } = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');

const PAGE_SIZE = 20;

Page({
  data: {
    loggedIn: false,
    list: [],
    page: 1,
    hasMore: true,
    loading: false,
    loadingMore: false,
    loadError: '',
    deletingId: null,
    selectMode: false,
    selectedIds: [],
    bulkDeleting: false,
  },

  onShow() {
    const loggedIn = nav.isLoggedIn();
    this.setData({ loggedIn });
    if (loggedIn) {
      this.reload();
    }
  },

  reload() {
    this.setData({ page: 1, list: [], hasMore: true, loadError: '' });
    this.loadList(true);
  },

  loadList(reset, done) {
    if (!nav.isLoggedIn()) {
      if (typeof done === 'function') done();
      return;
    }
    if (reset) {
      this.setData({ loading: true });
    } else if (!this.data.hasMore || this.data.loadingMore) {
      if (typeof done === 'function') done();
      return;
    } else {
      this.setData({ loadingMore: true });
    }

    const page = reset ? 1 : this.data.page;
    userApi
      .fetchRecords(page, PAGE_SIZE)
      .then(({ items }) => {
        const rows = items.map(normalizeRecord).filter(Boolean);
        const list = (reset ? rows : this.data.list.concat(rows)).map((item) => ({
          ...item,
          isSelected: false,
        }));
        const hasMore = rows.length >= PAGE_SIZE;
        this.setData({
          list,
          page: page + 1,
          hasMore,
          loading: false,
          loadingMore: false,
          loadError: '',
        });
        if (typeof done === 'function') done();
      })
      .catch((err) => {
        const msg = getErrorMessage(err, '加载历史失败');
        if (err && err.status === 401) {
          nav.goLogin();
          if (typeof done === 'function') done();
          return;
        }
        this.setData({
          loading: false,
          loadingMore: false,
          loadError: msg,
        });
        if (!reset) {
          dd.showToast({ type: 'fail', content: msg, duration: 2000 });
        }
        if (typeof done === 'function') done();
      });
  },

  onReachBottom() {
    this.loadList(false);
  },

  onPullDownRefresh() {
    if (!this.data.loggedIn) {
      dd.stopPullDownRefresh();
      return;
    }
    this.setData({ page: 1, list: [], hasMore: true, loadError: '' });
    this.loadList(true, () => {
      dd.stopPullDownRefresh();
      if (!this.data.loadError) {
        dd.showToast({ type: 'success', content: '刷新成功', duration: 1500 });
      }
    });
  },

  onRecordTap(e) {
    const id = e.currentTarget.dataset.id;
    if (this.data.selectMode) {
      this.toggleSelectId(id);
      return;
    }
    nav.openRecordDetail({ id, from: 'records' });
  },

  updateSelectionFlags(selectedIds) {
    const set = new Set((selectedIds || []).map(String));
    const list = this.data.list.map((item) => ({
      ...item,
      isSelected: set.has(String(item.id)),
    }));
    this.setData({ selectedIds: selectedIds || [], list });
  },

  toggleSelectId(id) {
    if (id == null || id === '') return;
    const key = String(id);
    const selectedIds = this.data.selectedIds.slice();
    const idx = selectedIds.indexOf(key);
    if (idx >= 0) selectedIds.splice(idx, 1);
    else selectedIds.push(key);
    this.updateSelectionFlags(selectedIds);
  },

  isSelected(id) {
    return this.data.selectedIds.indexOf(String(id)) >= 0;
  },

  onEnterSelectMode() {
    const list = this.data.list.map((item) => ({ ...item, isSelected: false }));
    this.setData({ selectMode: true, selectedIds: [], list });
  },

  onCancelSelect() {
    const list = this.data.list.map((item) => ({ ...item, isSelected: false }));
    this.setData({ selectMode: false, selectedIds: [], list });
  },

  onSelectAll() {
    const selectedIds = this.data.list.map((item) => String(item.id));
    this.updateSelectionFlags(selectedIds);
  },

  onToggleSelect(e) {
    const id = e.currentTarget.dataset.id;
    this.toggleSelectId(id);
  },

  onBulkDelete() {
    const { selectedIds, bulkDeleting } = this.data;
    if (bulkDeleting || !selectedIds.length) {
      dd.showToast({ type: 'none', content: '请先选择要删除的记录', duration: 2000 });
      return;
    }
    dd.confirm({
      title: '批量删除',
      content: `确定删除选中的 ${selectedIds.length} 条记录吗？`,
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ bulkDeleting: true });
        userApi
          .bulkDeleteRecords({ ids: selectedIds.map((id) => Number(id)) })
          .then((data) => {
            const deleted = (data && data.deleted) || selectedIds.length;
            dd.showToast({ type: 'success', content: `已删除 ${deleted} 条`, duration: 1500 });
            this.setData({ selectMode: false, selectedIds: [] });
            this.reload();
          })
          .catch((err) => {
            dd.showToast({
              type: 'fail',
              content: getErrorMessage(err, '批量删除失败'),
              duration: 2500,
            });
          })
          .finally(() => this.setData({ bulkDeleting: false }));
      },
    });
  },

  onClearAll() {
    if (this.data.bulkDeleting || !this.data.list.length) return;
    dd.confirm({
      title: '清空全部',
      content: '确定清空全部识别记录吗？此操作不可恢复。',
      confirmButtonText: '清空',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ bulkDeleting: true, selectMode: false, selectedIds: [] });
        userApi
          .bulkDeleteRecords({ all: true })
          .then((data) => {
            const deleted = (data && data.deleted) || 0;
            dd.showToast({
              type: 'success',
              content: deleted ? `已删除 ${deleted} 条` : '已清空',
              duration: 1500,
            });
            this.reload();
          })
          .catch((err) => {
            dd.showToast({
              type: 'fail',
              content: getErrorMessage(err, '清空失败'),
              duration: 2500,
            });
          })
          .finally(() => this.setData({ bulkDeleting: false }));
      },
    });
  },

  onDeleteTap(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || this.data.deletingId) return;
    dd.confirm({
      title: '删除记录',
      content: '确定删除这条识别记录吗？',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ deletingId: id });
        userApi
          .deleteRecord(id)
          .then(() => {
            dd.showToast({ type: 'success', content: '识别记录已删除', duration: 1500 });
            const list = this.data.list.filter((item) => String(item.id) !== String(id));
            this.setData({ list });
            if (!list.length) {
              this.setData({ hasMore: false });
            }
          })
          .catch((err) => {
            dd.showToast({
              type: 'fail',
              content: getErrorMessage(err, '删除失败'),
              duration: 2500,
            });
          })
          .finally(() => {
            this.setData({ deletingId: null });
          });
      },
    });
  },

  onGoLogin() {
    nav.goLogin();
  },

  onGoRecognize() {
    nav.navigateTo(ROUTES.RECOGNIZE);
  },

  onRetry() {
    this.reload();
  },
});
