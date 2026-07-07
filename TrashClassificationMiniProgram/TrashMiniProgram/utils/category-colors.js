/**
 * 四大类垃圾固定配色 — 识别结果、历史、首页等统一引用
 */
const MAJOR_CLASS_STYLES = {
  recyclable: {
    code: 'recyclable',
    label: '可回收物',
    color: '#1677ff',
    bg: '#e8f3ff',
  },
  kitchen: {
    code: 'kitchen',
    label: '厨余垃圾',
    color: '#52c41a',
    bg: '#f6ffed',
  },
  hazardous: {
    code: 'hazardous',
    label: '有害垃圾',
    color: '#ff4d4f',
    bg: '#fff1f0',
  },
  other: {
    code: 'other',
    label: '其他垃圾',
    color: '#8c8c8c',
    bg: '#f5f5f5',
  },
};

const MATCH_RULES = [
  { code: 'recyclable', pattern: /可回收|recycl/i },
  { code: 'kitchen', pattern: /厨余|易腐|湿垃圾|kitchen/i },
  { code: 'hazardous', pattern: /有害|危险|hazard/i },
  { code: 'other', pattern: /其他|干垃圾|other/i },
];

function getMajorClassStyle(name) {
  const text = name || '';
  for (let i = 0; i < MATCH_RULES.length; i += 1) {
    if (MATCH_RULES[i].pattern.test(text)) {
      return { ...MAJOR_CLASS_STYLES[MATCH_RULES[i].code] };
    }
  }
  return { ...MAJOR_CLASS_STYLES.other };
}

function attachMajorClassStyle(item, nameField) {
  if (!item) return item;
  const field = nameField || 'majorClassName';
  const style = getMajorClassStyle(item[field]);
  return {
    ...item,
    majorClassCode: style.code,
    majorClassColor: style.color,
    majorClassBg: style.bg,
  };
}

module.exports = {
  MAJOR_CLASS_STYLES,
  getMajorClassStyle,
  attachMajorClassStyle,
};
