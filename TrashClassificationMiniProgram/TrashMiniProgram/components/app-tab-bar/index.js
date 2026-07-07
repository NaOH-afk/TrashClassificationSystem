const TAB_LIST = [
  { pagePath: 'pages/user/home/home', name: '首页', icon: 'home' },
  { pagePath: 'pages/user/search/search', name: '查询', icon: 'search' },
  { pagePath: 'pages/user/records/records', name: '历史', icon: 'history' },
  { pagePath: 'pages/user/profile/profile', name: '我的', icon: 'profile' },
];

Component({
  properties: {
    selected: {
      type: Number,
      value: 0,
    },
  },

  data: {
    list: TAB_LIST,
  },

  methods: {
    onSwitch(e) {
      const { index, path } = e.currentTarget.dataset;
      if (!path) return;
      const current = this.data.selected;
      if (Number(index) === Number(current)) return;
      dd.reLaunch({ url: `/${path}` });
    },
  },
});
