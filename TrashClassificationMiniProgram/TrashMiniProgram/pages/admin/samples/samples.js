const adminApi = require('../../../services/admin');
const {
  normalizeSample,
  normalizeSampleStats,
  normalizeAdminCategory,
  sortAdminCategories,
  categoryPickerLabel,
} = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');

const PAGE_SIZE = 20;
const SPLIT_OPTIONS = ['train', 'val', 'test'];
const SPLIT_LABELS = ['训练集 train', '验证集 val', '测试集 test'];
const FILTER_ALL = 'all';
const FILTER_BACKFLOW = 'backflow';

const IMPORT_EXAMPLE = {
  samples: [
    {
      file_path: 'dataset/train/plastic/001.jpg',
      category_id: 1,
      split: 'train',
      source: 'TrashNet',
      quality_score: 0.95,
    },
    {
      file_path: 'dataset/val/cardboard/002.jpg',
      category_id: 2,
      split: 'val',
      source: 'TrashNet',
      quality_score: 0.3,
    },
  ],
};

function emptyQuickForm() {
  return {
    file_path: '',
    source: 'TrashNet',
    quality_score: '',
  };
}

function queueSubmitLabel(count) {
  return count > 0 ? `确认导入 ${count} 条` : '确认导入';
}

Page({
  events: {
    onBack() {
      nav.exitAdminSubToHub();
    },
  },

  data: {
    stats: null,
    list: [],
    page: 1,
    hasMore: true,
    loading: false,
    loadingMore: false,
    refreshing: false,
    loadError: '',
    showImport: false,
    importTab: 'form',
    importJson: '',
    importing: false,
    categories: [],
    categoryNames: [],
    categoryIndex: 0,
    splitOptions: SPLIT_OPTIONS,
    splitLabels: SPLIT_LABELS,
    splitIndex: 0,
    quickForm: emptyQuickForm(),
    importQueue: [],
    importSubmitLabel: queueSubmitLabel(0),
    categoriesLoaded: false,
    selectMode: false,
    selectedIds: [],
    bulkDeleting: false,
    sourceFilter: FILTER_ALL,
    exporting: false,
  },

  onLoad() {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    this.loadStats();
    this.reloadList();
  },

  loadStats() {
    return adminApi
      .fetchSampleStats()
      .then((data) => {
        this.setData({ stats: normalizeSampleStats(data) });
      })
      .catch((err) => {
        console.warn('sample stats', err);
      });
  },

  loadCategories() {
    return adminApi.fetchAdminCategories().then(({ items }) => {
      const categories = sortAdminCategories(
        items.map(normalizeAdminCategory).filter(Boolean)
      );
      const categoryNames = categories.map(categoryPickerLabel);
      this.setData({
        categories,
        categoryNames,
        categoryIndex: 0,
        categoriesLoaded: true,
      });
    });
  },

  getListFilters() {
    const { sourceFilter } = this.data;
    if (sourceFilter === FILTER_BACKFLOW) {
      return { backflow: true };
    }
    return {};
  },

  reloadList() {
    this.setData({ page: 1, list: [], hasMore: true, loadError: '' });
    return this.loadList(true);
  },

  loadList(reset) {
    if (reset) {
      this.setData({ loading: true });
    } else if (!this.data.hasMore || this.data.loadingMore) {
      return Promise.resolve();
    } else {
      this.setData({ loadingMore: true });
    }

    const page = reset ? 1 : this.data.page;
    return adminApi
      .fetchSamples(page, PAGE_SIZE, this.getListFilters())
      .then(({ items }) => {
        const rows = items.map(normalizeSample).filter(Boolean);
        const list = (reset ? rows : this.data.list.concat(rows)).map((item) => ({
          ...item,
          isSelected: false,
        }));
        this.setData({
          list,
          page: page + 1,
          hasMore: rows.length >= PAGE_SIZE,
          loading: false,
          loadingMore: false,
        });
      })
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          loadingMore: false,
          loadError: getErrorMessage(err, '加载失败'),
        });
      });
  },

  onReachBottom() {
    this.loadList(false);
  },

  onReload() {
    if (this.data.refreshing) return;
    this.setData({ refreshing: true, selectMode: false, selectedIds: [] });
    Promise.all([this.loadStats(), this.reloadList()])
      .then(() => {
        dd.showToast({ type: 'success', content: '刷新成功', duration: 1500 });
      })
      .catch(() => {})
      .finally(() => this.setData({ refreshing: false }));
  },

  onSourceFilterChange(e) {
    const sourceFilter = e.currentTarget.dataset.filter;
    if (!sourceFilter || sourceFilter === this.data.sourceFilter) return;
    this.setData({ sourceFilter, selectMode: false, selectedIds: [] });
    this.reloadList();
  },

  onExportBackflow() {
    if (this.data.exporting) return;
    const count = (this.data.stats && this.data.stats.backflowTotal) || 0;
    if (!count) {
      dd.showToast({ type: 'none', content: '暂无回流样本可导出', duration: 2000 });
      return;
    }
    dd.confirm({
      title: '导出回流样本',
      content: `将打包 ${count} 条回流样本（images/ + labels.json），是否继续？`,
      confirmButtonText: '导出',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.runExport({ backflow: '1' });
      },
    });
  },

  onExportSelected() {
    const { selectedIds, exporting } = this.data;
    if (exporting) return;
    if (!selectedIds.length) {
      dd.showToast({ type: 'none', content: '请先选择要导出的样本', duration: 2000 });
      return;
    }
    dd.confirm({
      title: '导出选中样本',
      content: `将打包 ${selectedIds.length} 条样本（images/ + labels.json），是否继续？`,
      confirmButtonText: '导出',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.runExport({ ids: selectedIds.join(',') });
      },
    });
  },

  runExport(query) {
    this.setData({ exporting: true });
    adminApi
      .exportSamples(query)
      .then((data) => {
        const savedPath = (data && data.saved_path) || '';
        const filename = (data && data.filename) || '';
        if (savedPath) {
          dd.alert({
            title: '导出成功',
            content: `文件：${filename}\n路径：${savedPath}`,
            buttonText: '知道了',
          });
          return;
        }
        dd.showToast({ type: 'success', content: '导出完成', duration: 2000 });
      })
      .catch((err) => {
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '导出失败'),
          duration: 2500,
        });
      })
      .finally(() => this.setData({ exporting: false }));
  },

  onToggleImport() {
    const showImport = !this.data.showImport;
    this.setData({ showImport });
    if (showImport && !this.data.categoriesLoaded) {
      this.loadCategories().catch((err) => {
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '加载细分类失败'),
          duration: 2500,
        });
      });
    }
  },

  onCloseImport() {
    this.setData({ showImport: false });
  },

  onModalCatch() {},

  onSwitchImportTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab && tab !== this.data.importTab) {
      this.setData({ importTab: tab });
    }
  },

  onQuickFormInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`quickForm.${field}`]: e.detail.value });
  },

  onCategoryPick(e) {
    this.setData({ categoryIndex: Number(e.detail.value) || 0 });
  },

  onSplitPick(e) {
    this.setData({ splitIndex: Number(e.detail.value) || 0 });
  },

  buildSampleFromForm() {
    const { quickForm, categories, categoryIndex, splitIndex } = this.data;
    const file_path = (quickForm.file_path || '').trim();
    const category = categories[categoryIndex];
    const split = SPLIT_OPTIONS[splitIndex] || 'train';

    if (!file_path) {
      return { error: '请填写文件路径' };
    }
    if (!category) {
      return { error: '请选择细分类' };
    }

    const sample = {
      file_path,
      category_id: category.id,
      split,
      source: (quickForm.source || '').trim() || 'TrashNet',
    };

    const q = (quickForm.quality_score || '').trim();
    if (q !== '') {
      const n = Number(q);
      if (Number.isNaN(n) || n < 0 || n > 1) {
        return { error: '质量分需在 0 ~ 1 之间' };
      }
      sample.quality_score = n;
    }

    return {
      sample,
      categoryLabel: `${category.id} · ${category.name}`,
    };
  },

  onAddToQueue() {
    const built = this.buildSampleFromForm();
    if (built.error) {
      dd.showToast({ type: 'fail', content: built.error, duration: 2000 });
      return;
    }

    const importQueue = this.data.importQueue.concat([
      {
        ...built.sample,
        categoryLabel: built.categoryLabel,
        _key: `${Date.now()}_${this.data.importQueue.length}`,
      },
    ]);

    this.setData({
      importQueue,
      importSubmitLabel: queueSubmitLabel(importQueue.length),
      quickForm: { ...emptyQuickForm(), source: this.data.quickForm.source || 'TrashNet' },
    });
    dd.showToast({ type: 'success', content: '已加入列表', duration: 1200 });
  },

  onRemoveFromQueue(e) {
    const key = e.currentTarget.dataset.key;
    const importQueue = this.data.importQueue.filter((item) => item._key !== key);
    this.setData({
      importQueue,
      importSubmitLabel: queueSubmitLabel(importQueue.length),
    });
  },

  submitImportSamples(samples) {
    if (this.data.importing) return Promise.resolve();
    if (!samples || !samples.length) {
      dd.showToast({ type: 'fail', content: '没有可导入的样本', duration: 2000 });
      return Promise.resolve();
    }

    const payload = {
      samples: samples.map(({ _key, categoryLabel, ...rest }) => rest),
    };

    this.setData({ importing: true });
    return adminApi
      .importSamples(payload)
      .then(() => {
        dd.showToast({ type: 'success', content: '导入成功', duration: 1500 });
        this.setData({
          showImport: false,
          importJson: '',
          importQueue: [],
          importSubmitLabel: queueSubmitLabel(0),
          quickForm: emptyQuickForm(),
        });
        return Promise.all([this.loadStats(), this.reloadList()]);
      })
      .catch((err) => {
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '导入失败'),
          duration: 2500,
        });
      })
      .finally(() => this.setData({ importing: false }));
  },

  onImportQueue() {
    this.submitImportSamples(this.data.importQueue);
  },

  onImportInput(e) {
    this.setData({ importJson: e.detail.value });
  },

  onFillExample() {
    this.setData({ importJson: JSON.stringify(IMPORT_EXAMPLE, null, 2) });
  },

  onImportJson() {
    const { importJson } = this.data;
    let body;
    try {
      body = JSON.parse(importJson || '{}');
    } catch (e) {
      dd.showToast({ type: 'fail', content: 'JSON 格式错误', duration: 2000 });
      return;
    }
    if (!body.samples || !Array.isArray(body.samples) || !body.samples.length) {
      dd.showToast({ type: 'fail', content: '需包含 samples 数组', duration: 2000 });
      return;
    }
    this.submitImportSamples(body.samples);
  },

  onItemTap(e) {
    const id = e.currentTarget.dataset.id;
    if (this.data.selectMode) {
      this.toggleSelectId(id);
      return;
    }
    nav.openAdminNestedPage(ROUTES.ADMIN_SAMPLE_DETAIL, { id }, ROUTES.ADMIN_SAMPLES);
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
      dd.showToast({ type: 'none', content: '请先选择要删除的样本', duration: 2000 });
      return;
    }
    dd.confirm({
      title: '批量删除',
      content: `确定删除选中的 ${selectedIds.length} 条样本吗？`,
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        this.setData({ bulkDeleting: true });
        adminApi
          .bulkDeleteSamples(selectedIds.map((id) => Number(id)))
          .then((data) => {
            const deleted = (data && data.deleted) || selectedIds.length;
            dd.showToast({ type: 'success', content: `已删除 ${deleted} 条`, duration: 1500 });
            this.setData({ selectMode: false, selectedIds: [] });
            return Promise.all([this.loadStats(), this.reloadList()]);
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

  onEditLabel(e) {
    const id = e.currentTarget.dataset.id;
    nav.openAdminNestedPage(ROUTES.ADMIN_SAMPLE_DETAIL, { id }, ROUTES.ADMIN_SAMPLES);
  },

  onDelete(e) {
    const id = e.currentTarget.dataset.id;
    if (this.data.selectMode) return;
    dd.confirm({
      title: '确认删除',
      content: '确定删除该样本吗？删除后无法恢复',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        adminApi
          .deleteSample(id)
          .then(() => {
            dd.showToast({ type: 'success', content: '已删除', duration: 1500 });
            this.loadStats();
            this.reloadList();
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
