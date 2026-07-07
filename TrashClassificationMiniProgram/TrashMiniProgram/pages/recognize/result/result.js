const storage = require('../../../utils/storage');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');
const {
  CORRECTION_MODAL_FIELDS,
  mapRecordDetailFields,
  openCorrectionModal,
  closeCorrectionModal,
  submitRecordCorrection,
} = require('../../../utils/record-correction');

Page({
  data: {
    ready: false,
    loggedIn: false,
    recordId: '',
    imageUrl: '',
    fineClassName: '',
    majorClassName: '',
    majorClassCode: 'other',
    majorClassColor: '#8c8c8c',
    confidence: '',
    inferenceMs: '',
    categoryId: '',
    isCorrected: false,
    predictedFineClassName: '',
    predictedMajorClassName: '',
    top3List: [],
    ...CORRECTION_MODAL_FIELDS,
  },

  onLoad(query) {
    const cached = storage.get(storage.KEYS.LAST_RECOGNIZE_RESULT);
    if (!cached) {
      dd.showToast({ type: 'fail', content: '无识别结果', duration: 2000 });
      setTimeout(() => dd.navigateBack(), 500);
      return;
    }
    this.setData({
      ready: true,
      loggedIn: nav.isLoggedIn(),
      recordId: query.record_id || cached.recordId || '',
      imageUrl: cached.imageUrl || '',
      fineClassName: cached.fineClassName || '-',
      majorClassName: cached.majorClassName || '-',
      majorClassCode: cached.majorClassCode || 'other',
      majorClassColor: cached.majorClassColor || '#8c8c8c',
      confidence: cached.confidence || '-',
      inferenceMs: cached.inferenceMs || '',
      categoryId: cached.categoryId || '',
      isCorrected: !!cached.isCorrected,
      predictedFineClassName: cached.predictedFineClassName || '',
      predictedMajorClassName: cached.predictedMajorClassName || '',
      top3List: cached.top3List || [],
    });
  },

  applyResultFields(fields) {
    this.setData({
      imageUrl: fields.imageUrl || this.data.imageUrl,
      fineClassName: fields.fineClassName || '-',
      majorClassName: fields.majorClassName || '-',
      majorClassCode: fields.majorClassCode || 'other',
      majorClassColor: fields.majorClassColor || this.data.majorClassColor,
      confidence: fields.confidence || this.data.confidence,
      inferenceMs: fields.inferenceMs || this.data.inferenceMs,
      categoryId: fields.categoryId || '',
      isCorrected: !!fields.isCorrected,
      predictedFineClassName: fields.predictedFineClassName || '',
      predictedMajorClassName: fields.predictedMajorClassName || '',
      top3List: fields.top3List || [],
    });

    const cached = storage.get(storage.KEYS.LAST_RECOGNIZE_RESULT);
    if (cached) {
      storage.set(storage.KEYS.LAST_RECOGNIZE_RESULT, {
        ...cached,
        fineClassName: fields.fineClassName,
        majorClassName: fields.majorClassName,
        majorClassCode: fields.majorClassCode,
        majorClassColor: fields.majorClassColor,
        categoryId: fields.categoryId,
        isCorrected: fields.isCorrected,
        predictedFineClassName: fields.predictedFineClassName,
        predictedMajorClassName: fields.predictedMajorClassName,
      });
    }
  },

  onAgain() {
    dd.navigateBack();
  },

  onViewRecord() {
    const { recordId } = this.data;
    if (!recordId) {
      dd.showToast({ type: 'none', content: '无关联记录 ID', duration: 2000 });
      return;
    }
    if (!nav.isLoggedIn()) {
      nav.goLogin();
      return;
    }
    nav.openRecordDetail({ id: recordId, from: 'result' });
  },

  onOpenCorrectModal() {
    const { recordId, loggedIn } = this.data;
    if (!recordId) {
      dd.showToast({ type: 'none', content: '无关联记录 ID', duration: 2000 });
      return;
    }
    if (!loggedIn) {
      nav.goLogin();
      return;
    }
    openCorrectionModal(this);
  },

  onCloseCorrectModal() {
    closeCorrectionModal(this);
  },

  onCorrectModalCatch() {},

  onCorrectCategoryPick(e) {
    this.setData({ correctCategoryIndex: Number(e.detail.value) || 0 });
  },

  onSubmitCorrect() {
    submitRecordCorrection(this, this.data.recordId, (data) => {
      this.applyResultFields(mapRecordDetailFields(data));
    });
  },
});
