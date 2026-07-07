const userApi = require('../../../services/user');
const { normalizeCategory } = require('../../../utils/format');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');
const { MAJOR_CLASS_STYLES } = require('../../../utils/category-colors');

const MAJOR_FILTERS = [
  { code: 'all', label: '全部' },
  { code: 'recyclable', label: '可回收' },
  { code: 'kitchen', label: '厨余' },
  { code: 'hazardous', label: '有害' },
  { code: 'other', label: '其他' },
];

const PAGE_SIZE = 30;

function filterByMajor(list, code) {
  if (!code || code === 'all') return list;
  return list.filter((item) => item.majorClassCode === code);
}

Page({
  data: {
    keyword: '',
    allCategories: [],
    searchList: [],
    displayList: [],
    loading: false,
    searching: false,
    loadingMore: false,
    searchMode: false,
    loadError: '',
    filterCode: 'all',
    majorFilters: MAJOR_FILTERS,
    listTitle: '细分类列表',
    emptyHint: '暂无数据',
    listPage: 1,
    hasMore: false,
  },

  onLoad() {
    this.loadCategories();
  },

  onShow() {
    const app = getApp();
    const code = app.globalData && app.globalData.searchFilterCode;
    if (!code) return;
    app.globalData.searchFilterCode = '';
    this.setData({
      filterCode: code,
      searchMode: false,
      keyword: '',
      listPage: 1,
    });
    if (this.data.allCategories.length) {
      this.updateDisplayList();
    } else {
      this.loadCategories();
    }
  },

  onPullDownRefresh() {
    if (this.data.searchMode) {
      this.doSearch(() => dd.stopPullDownRefresh());
    } else {
      this.loadCategories(() => dd.stopPullDownRefresh());
    }
  },

  onReachBottom() {
    if (this.data.searchMode || !this.data.hasMore || this.data.loadingMore) return;
    this.loadMoreDisplay();
  },

  loadCategories(done) {
    this.setData({ loading: true, loadError: '' });
    userApi
      .fetchCategories()
      .then(({ items }) => {
        const allCategories = items.map(normalizeCategory).filter(Boolean);
        this.setData({
          allCategories,
          loading: false,
          searchMode: false,
          listPage: 1,
        });
        this.updateDisplayList();
        if (typeof done === 'function') done();
      })
      .catch((err) => {
        this.setData({
          loading: false,
          loadError: getErrorMessage(err, '加载类别失败'),
        });
        if (typeof done === 'function') done();
      });
  },

  updateDisplayList() {
    const { searchMode, searchList, allCategories, filterCode, listPage } = this.data;
    const source = searchMode ? searchList : allCategories;
    const filtered = filterByMajor(source, filterCode);
    const end = listPage * PAGE_SIZE;
    const displayList = searchMode ? filtered : filtered.slice(0, end);
    const hasMore = !searchMode && filtered.length > end;

    this.setData({
      displayList,
      hasMore,
      listTitle: searchMode ? '搜索结果' : '细分类列表',
      emptyHint: searchMode
        ? '未找到相关垃圾，换个关键词试试吧～'
        : filterCode === 'all'
          ? '暂无分类数据'
          : `暂无「${(MAJOR_CLASS_STYLES[filterCode] || {}).label || ''}」相关条目`,
    });
  },

  loadMoreDisplay() {
    if (!this.data.hasMore) return;
    this.setData({ loadingMore: true });
    setTimeout(() => {
      this.setData({ listPage: this.data.listPage + 1, loadingMore: false });
      this.updateDisplayList();
    }, 300);
  },

  onRetry() {
    this.loadCategories();
  },

  onKeywordInput(e) {
    this.setData({ keyword: e.detail.value });
  },

  onFilterTap(e) {
    const { code } = e.currentTarget.dataset;
    this.setData({ filterCode: code, listPage: 1 });
    this.updateDisplayList();
  },

  onSearchTap() {
    this.doSearch();
  },

  onSearch() {
    this.doSearch();
  },

  doSearch(done) {
    const finish = typeof done === 'function' ? done : null;
    const q = (this.data.keyword || '').trim();
    if (!q) {
      this.setData({ searchMode: false, searchList: [], filterCode: 'all', listPage: 1 });
      this.updateDisplayList();
      if (finish) finish();
      return;
    }
    this.setData({ searching: true, searchMode: true, filterCode: 'all' });
    userApi
      .searchCategories(q)
      .then(({ items }) => {
        this.setData({
          searchList: items.map(normalizeCategory).filter(Boolean),
          searching: false,
        });
        this.updateDisplayList();
        if (finish) finish();
      })
      .catch((err) => {
        dd.showToast({ type: 'fail', content: getErrorMessage(err, '搜索失败'), duration: 2000 });
        this.setData({ searching: false });
        if (finish) finish();
      });
  },

  onCategoryTap(e) {
    const { id } = e.currentTarget.dataset;
    const item = this.data.displayList.find((c) => String(c.id) === String(id));
    if (!item) return;
    nav.openCategoryDetail({
      id: item.id,
      name: item.name,
      major: item.majorClassName,
      code: item.majorClassCode,
      desc: item.description,
      tip: item.disposal_tip,
    });
  },
});
