const userApi = require('../services/user');
const nav = require('./nav');
const { normalizeCategory, normalizeRecord, normalizeRecognizeResult } = require('./format');
const { getErrorMessage } = require('./response');

const CORRECTION_MODAL_FIELDS = {
  correctModalVisible: false,
  correctCategories: [],
  correctCategoryNames: [],
  correctCategoryIndex: 0,
  correcting: false,
  correctCategoriesLoading: false,
};

function categoryPickerLabel(cat) {
  if (!cat) return '';
  return cat.majorClassName ? `${cat.name}（${cat.majorClassName}）` : cat.name;
}

function loadCorrectionCategories() {
  return userApi.fetchCategories().then(({ items }) => {
    const categories = items
      .map(normalizeCategory)
      .filter(Boolean)
      .sort((a, b) => {
        const ma = a.majorClassName || '';
        const mb = b.majorClassName || '';
        if (ma !== mb) return ma.localeCompare(mb, 'zh-CN');
        return (a.name || '').localeCompare(b.name || 'zh-CN');
      });
    return {
      categories,
      categoryNames: categories.map(categoryPickerLabel),
    };
  });
}

function mapRecordDetailFields(data) {
  const base = normalizeRecord(data) || {};
  const extra = normalizeRecognizeResult(data) || {};
  const fineClassName = base.fineClassName || extra.fineClassName || '';
  const top3Raw = extra.top3List || [];
  const top3List = top3Raw.map((item) => ({
    ...item,
    isWinner:
      item.rank === 1 ||
      (fineClassName && item.name === fineClassName),
  }));

  return {
    imageUrl: base.imageUrl || extra.imageUrl,
    fineClassName,
    majorClassName: base.majorClassName || extra.majorClassName,
    majorClassCode: base.majorClassCode || extra.majorClassCode || 'other',
    majorClassColor: base.majorClassColor || extra.majorClassColor,
    confidence: base.confidence || extra.confidence,
    confidenceNum: base.confidenceNum || extra.confidenceNum || 0,
    source: base.source || data.source || '',
    timeText: base.timeText,
    timeRelative: base.timeRelative || base.timeText,
    inferenceMs: extra.inferenceMs || data.inference_ms || '',
    modelName: data.model_name || (data.model && data.model.name) || '',
    categoryId: base.categoryId || '',
    description: base.description || '',
    disposalTip: base.disposalTip || '',
    isCorrected: !!base.isCorrected,
    predictedFineClassName: base.predictedFineClassName || '',
    predictedMajorClassName: base.predictedMajorClassName || '',
    correctedAtText: base.correctedAtText || '',
    correctedByUsername: base.correctedByUsername || '',
    top3List,
  };
}

function openCorrectionModal(page) {
  if (page.data.correcting) return;
  page.setData({
    correctModalVisible: true,
    correctCategoriesLoading: true,
    correctCategoryIndex: 0,
  });
  loadCorrectionCategories()
    .then(({ categories, categoryNames }) => {
      if (!page.data.correctModalVisible) return;
      let index = 0;
      const currentId = String(page.data.categoryId || '');
      if (currentId) {
        const found = categories.findIndex((c) => String(c.id) === currentId);
        if (found >= 0) index = found;
      }
      page.setData({
        correctCategories: categories,
        correctCategoryNames: categoryNames,
        correctCategoryIndex: index,
        correctCategoriesLoading: false,
      });
    })
    .catch((err) => {
      page.setData({ correctCategoriesLoading: false, correctModalVisible: false });
      dd.showToast({
        type: 'fail',
        content: getErrorMessage(err, '加载类别失败'),
        duration: 2500,
      });
    });
}

function closeCorrectionModal(page) {
  page.setData({ correctModalVisible: false });
}

function submitRecordCorrection(page, recordId, onSuccess) {
  if (page.data.correcting || !recordId) return;
  const { correctCategories, correctCategoryIndex } = page.data;
  const category = correctCategories[correctCategoryIndex];
  if (!category) {
    dd.showToast({ type: 'none', content: '请选择修正类别', duration: 2000 });
    return;
  }
  if (String(category.id) === String(page.data.categoryId || '')) {
    dd.showToast({ type: 'none', content: '已是当前分类', duration: 2000 });
    return;
  }

  page.setData({ correcting: true });
  userApi
    .correctRecord(recordId, category.id)
    .then((data) => {
      dd.showToast({ type: 'success', content: '分类已更新', duration: 1500 });
      page.setData({ correctModalVisible: false });
      if (typeof onSuccess === 'function') onSuccess(data);
    })
    .catch((err) => {
      if (err && err.status === 401) {
        nav.goLogin();
        return;
      }
      dd.showToast({
        type: 'fail',
        content: getErrorMessage(err, '修正失败'),
        duration: 2500,
      });
    })
    .finally(() => page.setData({ correcting: false }));
}

module.exports = {
  CORRECTION_MODAL_FIELDS,
  mapRecordDetailFields,
  openCorrectionModal,
  closeCorrectionModal,
  submitRecordCorrection,
};
