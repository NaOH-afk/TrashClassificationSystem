Component({
  properties: {
    idle: { type: Boolean, value: true },
    loading: { type: Boolean, value: false },
    error: { type: String, value: '' },
    view: { type: Object, value: null },
    loadingHint: {
      type: String,
      value: '分析约需 30～180 秒，可点击右上角关闭',
    },
    showEmpty: { type: Boolean, value: false },
  },

  methods: {
    onCancelLoading() {
      this.triggerEvent('cancel');
    },
  },
});
