const userApi = require('../../../services/user');
const { getErrorMessage } = require('../../../utils/response');
const { normalizeRecognizeResult } = require('../../../utils/format');
const storage = require('../../../utils/storage');
const nav = require('../../../utils/nav');
const ROUTES = require('../../../config/routes');

const SOURCE_LABEL = {
  camera: '拍照',
  upload: '相册上传',
};

Page({
  data: {
    source: 'upload',
    sourceLabel: '相册上传',
    previewUrl: '',
    filePath: '',
    uploading: false,
    error: '',
    isCamera: false,
  },

  onLoad(query) {
    const source = (query && query.source) || 'upload';
    const isCamera = source === 'camera';
    this.setData({
      source,
      sourceLabel: SOURCE_LABEL[source] || source,
      isCamera,
    });
    // 必须用局部变量 source，不能读 this.data.source（setData 异步，此前会一直是 upload）
    this.pickImage(source);
  },

  pickImage(source) {
    const isCamera = source === 'camera';
    const chooseOptions = {
      count: 1,
      sourceType: isCamera ? ['camera'] : ['album'],
      success: (res) => {
        const path = this.extractImagePath(res);
        if (!path) {
          dd.showToast({ type: 'fail', content: '未获取到图片路径', duration: 2000 });
          return;
        }
        this.setData({
          filePath: path,
          previewUrl: path,
          error: '',
        });
      },
      fail: (err) => {
        const cancelled = err && (err.error === 11 || err.errorMessage === '用户取消');
        if (!cancelled) {
          dd.showToast({
            type: 'none',
            content: isCamera
              ? '无法打开相机（模拟器请改用相册识别或真机调试）'
              : '未选择图片',
            duration: 2500,
          });
        }
      },
    };

    if (isCamera) {
      chooseOptions.position = 'back';
    }

    if (isCamera && typeof dd.chooseMedia === 'function') {
      dd.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['camera'],
        camera: 'back',
        success: (res) => {
          const path = this.extractMediaPath(res);
          if (path) {
            this.setData({ filePath: path, previewUrl: path, error: '' });
          } else {
            dd.chooseImage(chooseOptions);
          }
        },
        fail: () => {
          dd.chooseImage(chooseOptions);
        },
      });
      return;
    }

    dd.chooseImage(chooseOptions);
  },

  extractImagePath(res) {
    if (res.filePaths && res.filePaths[0]) return res.filePaths[0];
    if (res.files && res.files[0] && res.files[0].path) return res.files[0].path;
    return '';
  },

  extractMediaPath(res) {
    if (res.tempFiles && res.tempFiles[0]) {
      return res.tempFiles[0].tempFilePath || res.tempFiles[0].path || '';
    }
    return '';
  },

  onPickImage() {
    this.pickImage(this.data.source);
  },

  onSubmit() {
    const { filePath, source, uploading } = this.data;
    if (uploading) return;
    if (!filePath) {
      dd.showToast({ type: 'fail', content: '请先选择图片', duration: 2000 });
      return;
    }

    this.setData({ uploading: true, error: '' });
    userApi
      .recognizeImage(filePath, source)
      .then((data) => {
        const result = normalizeRecognizeResult(data);
        storage.set(storage.KEYS.LAST_RECOGNIZE_RESULT, result);
        nav.navigateTo(ROUTES.RECOGNIZE_RESULT, {
          record_id: result.recordId || '',
        });
        dd.showToast({
          type: 'success',
          content: `识别完成：${result.fineClassName || '未知'}`,
          duration: 2000,
        });
      })
      .catch((err) => {
        this.setData({
          error: getErrorMessage(err, '识别失败'),
        });
        dd.showToast({
          type: 'fail',
          content: getErrorMessage(err, '识别失败'),
          duration: 2500,
        });
      })
      .finally(() => {
        this.setData({ uploading: false });
      });
  },
});
