const userApi = require('../../../services/user');
const { getErrorMessage } = require('../../../utils/response');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');
const { APP_VERSION } = require('../../../utils/config');
const {
  CORRECTION_MODAL_FIELDS,
  mapRecordDetailFields,
  openCorrectionModal,
  closeCorrectionModal,
  submitRecordCorrection,
} = require('../../../utils/record-correction');

function formatSourceLabel(source) {
  if (!source) return '';
  const s = String(source).toLowerCase();
  if (s === 'upload') return '相册上传';
  if (s === 'camera') return '拍照识别';
  return source;
}

Page({
  data: {
    returnFrom: 'records',
    recordId: '',
    loading: true,
    error: '',
    imageUrl: '',
    fineClassName: '',
    majorClassName: '',
    majorClassCode: 'other',
    confidence: '',
    confidenceNum: 0,
    source: '',
    sourceLabel: '',
    timeText: '',
    timeRelative: '',
    inferenceMs: '',
    modelName: '',
    categoryId: '',
    description: '',
    disposalTip: '',
    isCorrected: false,
    predictedFineClassName: '',
    predictedMajorClassName: '',
    correctedAtText: '',
    correctedByUsername: '',
    top3List: [],
    appVersion: APP_VERSION,
    ...CORRECTION_MODAL_FIELDS,
  },

  events: {
    onBack() {
      nav.exitRecordDetail(this.data.returnFrom);
    },
  },

  onLoad(query) {
    if (!nav.guardAuth()) {
      setTimeout(() => nav.goLogin(), 500);
      return;
    }
    const id = query.id;
    if (!id) {
      this.setData({ loading: false, error: '缺少记录 ID' });
      return;
    }
    this.setData({
      recordId: id,
      returnFrom: query.from || 'records',
    });
    this.loadDetail(id);
  },

  applyDetail(data) {
    const fields = mapRecordDetailFields(data);
    this.setData({
      ...fields,
      sourceLabel: formatSourceLabel(fields.source),
    });
  },

  loadDetail(id) {
    this.setData({ loading: true, error: '' });
    userApi
      .fetchRecordDetail(id)
      .then((data) => {
        this.applyDetail(data);
        this.setData({ loading: false });
      })
      .catch((err) => {
        if (err && err.status === 401) {
          nav.goLogin();
          return;
        }
        this.setData({
          loading: false,
          error: getErrorMessage(err, '加载详情失败'),
        });
      });
  },

  onViewCategory() {
    const {
      categoryId,
      fineClassName,
      majorClassName,
      majorClassCode,
      description,
      disposalTip,
    } = this.data;
    if (!fineClassName) {
      dd.showToast({ type: 'none', content: '暂无类别信息', duration: 2000 });
      return;
    }
    nav.navigateTo(ROUTES.CATEGORY_DETAIL, {
      id: categoryId || '',
      name: fineClassName,
      major: majorClassName,
      code: majorClassCode,
      desc: description,
      tip: disposalTip,
    });
  },

  onReRecognize() {
    nav.navigateTo(ROUTES.RECOGNIZE);
  },

  onOpenCorrectModal() {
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
      this.applyDetail(data);
    });
  },
});
