const adminApi = require('../../../../services/admin');
const {
  normalizeSample,
  normalizeAdminCategory,
  sortAdminCategories,
  categoryPickerLabel,
} = require('../../../../utils/format');
const { getErrorMessage } = require('../../../../utils/response');
const nav = require('../../../../utils/nav');
const ROUTES = require('../../../../config/routes');
const {
  loadSamplePreview,
  clearSampleImageCache,
  resolveSampleDirectUrl,
  needsAuthenticatedSampleFetch,
} = require('../../../../utils/sample-image');

const SPLIT_OPTIONS = ['train', 'val', 'test'];
const SPLIT_LABELS = ['训练集 train', '验证集 val', '测试集 test'];

Page({
  events: {
    onBack() {
      nav.exitAdminSubToParent(ROUTES.ADMIN_SAMPLES);
    },
  },

  data: {
    sampleId: '',
    loading: true,
    error: '',
    detail: {},
    previewLoading: false,
    previewError: '',
    categories: [],
    categoryNames: [],
    categoryIndex: 0,
    splitOptions: SPLIT_OPTIONS,
    splitLabels: SPLIT_LABELS,
    splitIndex: 0,
    form: {
      category_id: '',
      split: 'train',
      quality_score: '',
    },
    saving: false,
  },

  onLoad(query) {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    if (!query.id) {
      this.setData({ loading: false, error: '缺少样本 ID' });
      return;
    }
    this.setData({ sampleId: query.id });
    Promise.all([this.loadCategories(), adminApi.fetchSampleDetail(query.id)])
      .then(([, data]) => this.applyDetail(data))
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          error: getErrorMessage(err, '加载失败'),
        });
      });
  },

  loadCategories() {
    return adminApi.fetchAdminCategories().then(({ items }) => {
      const categories = sortAdminCategories(
        items.map(normalizeAdminCategory).filter(Boolean)
      );
      const categoryNames = categories.map(categoryPickerLabel);
      this.setData({ categories, categoryNames });
    });
  },

  applyDetail(data) {
    const detail = normalizeSample(data) || {};
    const splitIndex = Math.max(0, SPLIT_OPTIONS.indexOf(detail.split));
    const categories = this.data.categories;
    let categoryIndex = categories.findIndex(
      (c) => String(c.id) === String(detail.category_id)
    );
    if (categoryIndex < 0) categoryIndex = 0;
    this._previewImageRetryCount = 0;
    this._previewAuthFallbackTried = false;

    const directUrl = resolveSampleDirectUrl(data);
    const needsAuthFetch = detail.hasImage && needsAuthenticatedSampleFetch(data);

    this.setData({
      loading: false,
      detail: {
        ...detail,
        previewUrl: directUrl,
        fallbackPreviewUrl: directUrl,
      },
      previewLoading: needsAuthFetch,
      previewError: detail.hasImage && !directUrl && !needsAuthFetch ? '图片路径无效' : detail.hasImage ? '' : '暂无图片',
      categoryIndex,
      splitIndex: splitIndex >= 0 ? splitIndex : 0,
      form: {
        category_id: detail.category_id,
        split: detail.split || 'train',
        quality_score: detail.quality_score,
      },
    });
    if (needsAuthFetch) {
      this.loadPreviewImage(data);
    }
  },

  loadPreviewImage(sample) {
    this._previewReqId = (this._previewReqId || 0) + 1;
    const reqId = this._previewReqId;
    this.setData({ previewLoading: true, previewError: '' });
    loadSamplePreview(sample, this._previewImageRetryCount || 0)
      .then((previewUrl) => {
        if (reqId !== this._previewReqId) return;
        if (previewUrl) {
          this.setData({
            'detail.previewUrl': previewUrl,
            'detail.fallbackPreviewUrl': previewUrl,
            previewLoading: false,
            previewError: '',
          });
          return;
        }
        this.setData({ previewLoading: false, previewError: '暂无图片' });
      })
      .catch((err) => {
        if (reqId !== this._previewReqId) return;
        const msg = getErrorMessage(err, '图片加载失败');
        this.setData({ previewLoading: false, previewError: msg });
      });
  },

  onPreviewImageError() {
    const filePath = this.data.detail && this.data.detail.file_path;
    if (!filePath) {
      this.setData({ previewLoading: false, previewError: '图片无法显示' });
      return;
    }

    // 公开 /media/ 地址失败时，再尝试带 JWT 的管理员图片接口
    if (!this._previewAuthFallbackTried && resolveSampleDirectUrl(this.data.detail)) {
      this._previewAuthFallbackTried = true;
      clearSampleImageCache(filePath);
      this.setData({
        'detail.previewUrl': '',
        previewLoading: true,
        previewError: '',
      });
      this.loadPreviewImage({ file_path: filePath });
      return;
    }

    const retryCount = this._previewImageRetryCount || 0;
    if (filePath) clearSampleImageCache(filePath);

    if (retryCount >= 1) {
      this.setData({
        'detail.previewUrl': '',
        previewLoading: false,
        previewError:
          '图片无法显示，请确认 media/dataset 或 media/recognitions 下存在对应文件',
      });
      return;
    }

    this._previewImageRetryCount = retryCount + 1;
    this.setData({
      'detail.previewUrl': '',
      previewLoading: true,
      previewError: '',
    });
    this.loadPreviewImage({ file_path: filePath });
  },

  onCategoryPick(e) {
    const index = Number(e.detail.value);
    const cat = this.data.categories[index];
    this.setData({
      categoryIndex: index,
      'form.category_id': cat ? cat.id : '',
    });
  },

  onSplitPick(e) {
    const index = Number(e.detail.value);
    this.setData({
      splitIndex: index,
      'form.split': SPLIT_OPTIONS[index],
    });
  },

  onFormInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: e.detail.value });
  },

  onSave() {
    const { sampleId, form, saving } = this.data;
    if (saving) return;

    if (!form.category_id) {
      dd.showToast({ type: 'fail', content: '请选择细分类', duration: 2000 });
      return;
    }

    const body = {
      category_id: Number(form.category_id) || form.category_id,
      split: form.split,
    };

    const qStr = form.quality_score != null ? String(form.quality_score).trim() : '';
    if (qStr !== '') {
      const q = parseFloat(qStr);
      if (Number.isNaN(q) || q < 0 || q > 1) {
        dd.showToast({ type: 'fail', content: '质量分需在 0 ~ 1 之间', duration: 2500 });
        return;
      }
      body.quality_score = q;
    }

    this.setData({ saving: true });
    adminApi
      .updateSample(sampleId, body)
      .then(() => {
        dd.showToast({ type: 'success', content: '修改已保存', duration: 1500 });
        return adminApi.fetchSampleDetail(sampleId);
      })
      .then((data) => this.applyDetail(data))
      .catch((err) => {
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '保存失败'),
          duration: 2500,
        });
      })
      .finally(() => this.setData({ saving: false }));
  },

  onDelete() {
    const { sampleId } = this.data;
    dd.confirm({
      title: '确认删除',
      content: '确定删除该样本吗？删除后无法恢复',
      confirmButtonText: '确认',
      cancelButtonText: '取消',
      success: (res) => {
        if (!res.confirm) return;
        adminApi
          .deleteSample(sampleId)
          .then(() => {
            dd.showToast({ type: 'success', content: '样本已删除', duration: 1500 });
            setTimeout(() => dd.navigateBack(), 400);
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
