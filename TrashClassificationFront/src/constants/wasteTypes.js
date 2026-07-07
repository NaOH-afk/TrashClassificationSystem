export const WASTE_TYPE_MAP = {
  有害垃圾: {
    color: '#F44336',
    bgTint: '#FFEBEE',
    svg: '/svg/有害垃圾.svg',
    className: 'waste-type-harmful',
  },
  可回收垃圾: {
    color: '#2196F3',
    bgTint: '#E3F2FD',
    svg: '/svg/可回收垃圾.svg',
    className: 'waste-type-recyclable',
  },
  厨余垃圾: {
    color: '#4CAF50',
    bgTint: '#E8F5E9',
    svg: '/svg/厨余垃圾.svg',
    className: 'waste-type-food',
  },
  其他垃圾: {
    color: '#9E9E9E',
    bgTint: '#F5F5F5',
    svg: '/svg/其他垃圾.svg',
    className: 'waste-type-other',
  },
};

export const WASTE_TIPS = [
  {
    title: '可回收垃圾',
    color: '#2196F3',
    bgTint: '#E3F2FD',
    svg: '/svg/可回收垃圾.svg',
    text: '纸、塑、金、玻、织，清洁投放',
  },
  {
    title: '厨余垃圾',
    color: '#4CAF50',
    bgTint: '#E8F5E9',
    svg: '/svg/厨余垃圾.svg',
    text: '剩菜剩饭、果皮菜叶，沥干水分',
  },
  {
    title: '有害垃圾',
    color: '#F44336',
    bgTint: '#FFEBEE',
    svg: '/svg/有害垃圾.svg',
    text: '电池、灯管、过期药品，密封投放',
  },
  {
    title: '其他垃圾',
    color: '#9E9E9E',
    bgTint: '#F5F5F5',
    svg: '/svg/其他垃圾.svg',
    text: '烟头、纸巾、一次性餐具',
  },
];

export function getWasteType(name) {
  return WASTE_TYPE_MAP[name] || WASTE_TYPE_MAP['其他垃圾'];
}

export const MAJOR_CLASS_META = {
  可回收垃圾: {
    summary: '纸、塑、金、玻、织等，清洁干燥后投放',
    examples: ['塑料瓶', '纸箱', '易拉罐', '旧衣服'],
    precautions: ['投放前请清洁干燥', '纸类请压扁，减少体积', '玻璃制品小心轻放，防止破碎'],
    steps: ['去除残留物', '清洁干燥', '投入可回收垃圾桶'],
    misconceptions: [
      { ok: false, text: '带油污的餐盒可直接回收' },
      { ok: true, text: '洗净晾干后属于可回收垃圾' },
    ],
  },
  厨余垃圾: {
    summary: '剩菜剩饭、果皮菜叶等易腐有机垃圾',
    examples: ['果皮', '剩饭', '菜叶', '茶叶渣'],
    precautions: ['投放前沥干水分', '去除包装袋等杂质', '大骨头、硬壳类建议投其他垃圾'],
    steps: ['沥干汤汁', '去除非厨余杂质', '投入厨余垃圾桶'],
    misconceptions: [
      { ok: false, text: '塑料袋装的厨余可一起投放' },
      { ok: true, text: '应倒入桶内，袋子投其他垃圾' },
    ],
  },
  有害垃圾: {
    summary: '废电池、废灯管、过期药品等有害废弃物',
    examples: ['电池', '灯泡', '过期药', '油漆桶'],
    precautions: ['防止破碎，避免有害物质泄漏', '不要与普通垃圾混投', '建议原包装密封或送至专用回收点'],
    steps: ['检查是否破损', '妥善包装', '投入有害垃圾收集容器'],
    misconceptions: [
      { ok: false, text: '和普通灯泡一起丢其他垃圾' },
      { ok: true, text: '节能灯、荧光灯属于有害垃圾' },
    ],
  },
  其他垃圾: {
    summary: '除上述三类外，难以回收或处理的其他垃圾',
    examples: ['烟头', '纸巾', '一次性餐具', '污染纸张'],
    precautions: ['污染纸张、脏塑料袋投其他垃圾', '一次性餐具建议沥干后投放', '大件垃圾请按当地规定处理'],
    steps: ['确认不属于前三类', '简单整理', '投入其他垃圾桶'],
    misconceptions: [
      { ok: false, text: '所有不确定的都投其他垃圾' },
      { ok: true, text: '可先查询分类或拍照识别' },
    ],
  },
};

export function getMajorClassMeta(name) {
  return MAJOR_CLASS_META[name] || MAJOR_CLASS_META['其他垃圾'];
}

export function getWasteTip(name) {
  return WASTE_TIPS.find((t) => t.title === name) || WASTE_TIPS[3];
}
