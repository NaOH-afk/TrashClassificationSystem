const { mediaUrl } = require('./response');
const { resolveSampleDirectUrl } = require('./sample-image');
const { attachMajorClassStyle } = require('./category-colors');

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const p = (n) => (n < 10 ? `0${n}` : n);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function formatRelativeTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const p = (n) => (n < 10 ? `0${n}` : n);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.floor((todayStart - dayStart) / 86400000);
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  if (diffDays === 0) return `今天 ${hm}`;
  if (diffDays === 1) return `昨天 ${hm}`;
  if (d.getFullYear() === now.getFullYear()) {
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}`;
  }
  return formatTime(iso);
}

function pickName(obj, keys) {
  if (!obj) return '';
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    if (obj[k]) return obj[k];
  }
  return '';
}

function normalizeCategory(item) {
  if (!item) return null;
  const major =
    item.major_class_name ||
    pickName(item.major_class, ['name']) ||
    item.major_class ||
    '';
  return attachMajorClassStyle({
    id: item.id,
    name: item.name || '未命名',
    description: item.description || '',
    disposal_tip: item.disposal_tip || '',
    majorClassName: major,
  });
}

function normalizeAdminCategory(item) {
  if (!item) return null;
  const majorId = item.major_class_id || pickName(item.major_class, ['id']) || item.major_class;
  const majorName =
    item.major_class_name || pickName(item.major_class, ['name']) || '';
  return attachMajorClassStyle({
    id: item.id,
    major_class_id: majorId,
    name: item.name || '',
    code: item.code || '',
    description: item.description || '',
    disposal_tip: item.disposal_tip || '',
    is_active: item.is_active !== false,
    majorClassName: majorName,
    activeText: item.is_active === false ? '已停用' : '启用',
  });
}

/** 细分类按 ID 数字升序（picker / 列表展示用） */
function sortAdminCategories(list) {
  return [...list].sort((a, b) => {
    const idA = Number(a.id);
    const idB = Number(b.id);
    if (!Number.isNaN(idA) && !Number.isNaN(idB)) return idA - idB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function categoryPickerLabel(item) {
  if (!item) return '';
  return `${item.id} · ${item.name}${item.code ? ` (${item.code})` : ''}`;
}

function normalizeMajorClass(item) {
  if (!item) return null;
  const codeKey = (item.code || '').trim().toLowerCase();
  const knownCodes = ['recyclable', 'kitchen', 'hazardous', 'other'];
  const styled = attachMajorClassStyle({
    majorClassName: item.name || '',
  });
  const majorClassCode =
    knownCodes.indexOf(codeKey) >= 0 ? codeKey : styled.majorClassCode;
  return {
    id: item.id,
    name: item.name || '',
    code: item.code || '',
    majorClassName: item.name || '',
    majorClassCode,
  };
}

function parseSamplePath(filePath) {
  if (!filePath) return { pathPrefix: '', pathShort: '' };
  const parts = String(filePath).split('/').filter(Boolean);
  if (parts.length <= 2) {
    return { pathPrefix: '', pathShort: filePath };
  }
  return {
    pathPrefix: `${parts.slice(0, -2).join('/')}/`,
    pathShort: parts.slice(-2).join('/'),
  };
}

function normalizeSampleSplit(split) {
  const s = (split || '').toLowerCase();
  if (s === 'train' || s === 'val' || s === 'test') return s;
  return 'other';
}

function isBackflowSample(item) {
  if (!item) return false;
  const source = String(item.source || '').toLowerCase();
  const path = String(item.file_path || '').replace(/\\/g, '/');
  return source === 'recognition_correction' || path.startsWith('recognitions/');
}

function normalizeSample(item) {
  if (!item) return null;
  const categoryName =
    item.category_name || pickName(item.category, ['name']) || '';
  const categoryId = item.category_id || pickName(item.category, ['id']) || '';
  const { pathPrefix, pathShort } = parseSamplePath(item.file_path || '');
  const splitCode = normalizeSampleSplit(item.split);
  return {
    id: item.id,
    file_path: item.file_path || '',
    pathPrefix,
    pathShort: pathShort || item.file_path || '',
    category_id: categoryId,
    categoryName,
    categoryLabel: categoryName
      ? `类 ${categoryId}（${categoryName}）`
      : `类 ${categoryId}`,
    split: item.split || '',
    splitCode,
    source: item.source || '',
    isBackflow: isBackflowSample(item),
    quality_score:
      item.quality_score != null ? String(item.quality_score) : '',
    created_at: item.created_at || '',
    timeText: formatTime(item.created_at),
    previewUrl: resolveSampleDirectUrl(item),
    imageUrl: resolveSampleDirectUrl(item),
    hasImage: !!(item.file_path || item.image_url),
  };
}

function formatAcc(v) {
  if (v == null || v === '') return '-';
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  return n <= 1 ? `${(n * 100).toFixed(1)}%` : `${n.toFixed(1)}%`;
}

function inferModelDescription(name) {
  const n = (name || '').toLowerCase();
  if (/mobilenet/i.test(n)) {
    return 'MobileNet 系列轻量级分类模型，适合移动端部署';
  }
  if (/resnet/i.test(n)) {
    return 'ResNet 深度残差网络，准确率较高，适合服务端推理';
  }
  if (/efficientnet/i.test(n)) {
    return 'EfficientNet 高效网络，在精度与速度间取得较好平衡';
  }
  if (/mock|demo/i.test(n)) {
    return '演示用 mock 模型，用于开发测试';
  }
  return '';
}

function normalizeModel(item) {
  if (!item) return null;
  const { pathPrefix, pathShort } = parseSamplePath(item.file_path || '');
  const trainedAt = item.trained_at || item.created_at || '';
  return {
    id: item.id,
    name: item.name || '',
    file_path: item.file_path || '',
    pathPrefix,
    pathShort: pathShort || item.file_path || '',
    is_active: !!item.is_active,
    activeText: item.is_active ? '当前启用' : '未启用',
    train_acc: formatAcc(item.train_acc),
    val_acc: formatAcc(item.val_acc),
    test_acc: formatAcc(item.test_acc),
    train: accStatBar(item.train_acc),
    val: accStatBar(item.val_acc),
    test: accStatBar(item.test_acc),
    trained_at: trainedAt,
    timeText: formatTime(trainedAt),
    description: inferModelDescription(item.name),
    config_json: item.config_json,
  };
}

function formatEvaluationText(data) {
  if (!data) return { summary: '', matrixText: '', reportText: '' };
  const cm = data.confusion_matrix || data;
  let matrixText = '';
  if (cm.labels && cm.matrix) {
    matrixText = `标签: ${cm.labels.join(', ')}\n`;
    cm.matrix.forEach((row, i) => {
      matrixText += `${cm.labels[i] || i}: [${row.join(', ')}]\n`;
    });
  }
  const report = data.report_json || data.report || {};
  return {
    summary: data.accuracy != null ? `accuracy: ${data.accuracy}` : '',
    matrixText: matrixText || JSON.stringify(cm, null, 2),
    reportText: JSON.stringify(report, null, 2),
  };
}

function formatClassMetric(v) {
  if (v == null || v === '') return '-';
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  const pct = n <= 1 ? n * 100 : n;
  return pct % 1 === 0 ? `${pct.toFixed(0)}%` : `${pct.toFixed(1)}%`;
}

function parseClassificationReport(report) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) return [];
  const skip = { accuracy: 1, 'macro avg': 1, 'weighted avg': 1, 'micro avg': 1 };
  return Object.keys(report)
    .filter((key) => !skip[key.toLowerCase()])
    .map((key) => {
      const item = report[key];
      if (!item || typeof item !== 'object') return null;
      const hasMetrics =
        item.precision != null ||
        item.recall != null ||
        item['f1-score'] != null ||
        item.f1 != null;
      if (!hasMetrics) return null;
      return {
        name: key,
        precision: formatClassMetric(item.precision),
        recall: formatClassMetric(item.recall),
        f1: formatClassMetric(item['f1-score'] != null ? item['f1-score'] : item.f1),
        support: item.support != null ? String(item.support) : '-',
        isLast: false,
      };
    })
    .filter(Boolean)
    .map((row, index, arr) => ({
      ...row,
      isLast: index === arr.length - 1,
    }));
}

function emptyModelEvaluation() {
  return {
    hasData: false,
    modelName: '',
    accuracyText: '-',
    accuracyBar: accStatBar(null),
    evaluatedAtText: '',
    matrixLabels: [],
    matrixRows: [],
    matrixHasData: false,
    reportRows: [],
    hasReport: false,
  };
}

function normalizeModelEvaluation(data) {
  if (!data || typeof data !== 'object') {
    return emptyModelEvaluation();
  }

  const matrix = normalizeConfusionMatrix(data);
  const report = data.report_json || data.report || {};
  const accRaw =
    data.accuracy != null
      ? data.accuracy
      : report.accuracy != null
        ? report.accuracy
        : null;
  const accuracyBar = accStatBar(accRaw);
  const reportRows = parseClassificationReport(report);

  return {
    hasData:
      matrix.hasData ||
      accRaw != null ||
      reportRows.length > 0 ||
      !!data.evaluated_at,
    modelName: data.model_name || '',
    accuracyText: accuracyBar.text,
    accuracyBar,
    evaluatedAtText: formatTime(data.evaluated_at) || '',
    matrixLabels: matrix.colLabels || [],
    matrixColLabels: matrix.colLabels || [],
    matrixRows: matrix.rows,
    matrixHasData: matrix.hasData,
    reportRows,
    hasReport: reportRows.length > 0,
  };
}

function normalizeSampleStats(data) {
  if (!data) return null;
  const split = data.split || {};
  const hint = data.requirements_hint || {};
  const categoryCount = data.category_count != null ? data.category_count : 0;
  const sampleTotal = data.sample_total != null ? data.sample_total : 0;
  const backflowTotal = data.backflow_total != null ? data.backflow_total : 0;
  const minCategories = hint.min_categories != null ? hint.min_categories : 0;
  const minSamples = hint.min_samples != null ? hint.min_samples : 0;
  return {
    categoryCount,
    sampleTotal,
    backflowTotal,
    splitTrain: split.train != null ? split.train : 0,
    splitVal: split.val != null ? split.val : 0,
    splitTest: split.test != null ? split.test : 0,
    minCategories,
    minSamples,
    categoriesMet: !!hint.categories_met,
    samplesMet: !!hint.samples_met,
    categoriesWarn: !hint.categories_met,
    samplesWarn: !hint.samples_met,
  };
}

function toStatItems(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  if (data && Array.isArray(data.results)) return data.results;
  if (data && Array.isArray(data.points)) return data.points;
  return [];
}

function formatPct(v) {
  if (v == null || v === '') return '-';
  const n = Number(v);
  if (Number.isNaN(n)) return String(v);
  const pct = n <= 1 ? n * 100 : n;
  return pct % 1 === 0 ? `${pct.toFixed(0)}%` : `${pct.toFixed(1)}%`;
}

function calcBarWidth(pct) {
  const n = Number(pct);
  if (Number.isNaN(n)) return '0%';
  const v = n <= 1 ? n * 100 : n;
  return `${Math.min(100, Math.max(0, v))}%`;
}

function calcPctFromCount(count, total) {
  if (!total) return 0;
  return (count / total) * 100;
}

function accStatBar(value) {
  if (value == null || value === '') {
    return { text: '-', barWidth: '0%', isZero: true };
  }
  const n = Number(value);
  if (Number.isNaN(n)) {
    const m = String(value).match(/([\d.]+)/);
    if (m) return accStatBar(parseFloat(m[1]));
    return { text: String(value), barWidth: '0%', isZero: true };
  }
  const num = n <= 1 ? n * 100 : n;
  const text = num % 1 === 0 ? `${num.toFixed(0)}%` : `${num.toFixed(1)}%`;
  return {
    text,
    barWidth: `${Math.min(100, Math.max(0, num))}%`,
    isZero: num === 0,
  };
}

function formatTrendLabel(label) {
  if (!label) return '-';
  const d = new Date(label);
  if (!Number.isNaN(d.getTime())) {
    const p = (n) => (n < 10 ? `0${n}` : n);
    return `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const s = String(label);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(5, 10);
  if (s.length >= 10) return s.slice(5, 10);
  return s;
}

function isTrendDateKey(key) {
  if (!key || key === '-') return false;
  if (/^\d{4}-\d{2}-\d{2}/.test(String(key))) return true;
  const d = new Date(key);
  return !Number.isNaN(d.getTime());
}

/** 解析识别趋势接口多种返回结构 */
function extractTrendRawPoints(data) {
  if (data == null) return [];
  if (Array.isArray(data)) return data;

  if (typeof data !== 'object') return [];

  const listKeys = ['items', 'results', 'points', 'series', 'buckets', 'daily', 'data'];
  for (let i = 0; i < listKeys.length; i += 1) {
    const key = listKeys[i];
    if (Array.isArray(data[key])) return data[key];
  }

  const mapKeys = ['by_date', 'by_day', 'daily_map', 'counts'];
  for (let j = 0; j < mapKeys.length; j += 1) {
    const mk = mapKeys[j];
    const obj = data[mk];
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      return Object.keys(obj).map((date) => ({
        date,
        count: obj[date],
      }));
    }
  }

  if (data.count != null || data.total != null) {
    return [
      {
        count: data.count != null ? data.count : data.total,
        __aggregateOnly: true,
      },
    ];
  }

  return [];
}

function normalizeTrendPoints(rawPoints) {
  const items = rawPoints
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const label =
        item.date ||
        item.day ||
        item.stat_date ||
        item.bucket ||
        item.period ||
        item.label ||
        item.date_key ||
        item.created_at ||
        '';
      const count =
        item.count != null
          ? item.count
          : item.value != null
            ? item.value
            : item.total != null
              ? item.total
              : 0;
      if (item.__aggregateOnly && !label) {
        return {
          label: '-',
          labelShort: '-',
          count: Number(count) || 0,
          sortKey: '',
          aggregateOnly: true,
        };
      }
      if (!label && count === 0) return null;
      return {
        label: label || '-',
        labelShort: formatTrendLabel(label),
        count: Number(count) || 0,
        sortKey: isTrendDateKey(label) ? String(label).slice(0, 10) : '',
        aggregateOnly: false,
      };
    })
    .filter(Boolean);

  items.sort((a, b) => {
    if (a.sortKey && b.sortKey) return a.sortKey.localeCompare(b.sortKey);
    if (a.sortKey) return -1;
    if (b.sortKey) return 1;
    return 0;
  });

  const total = items.reduce((s, i) => s + i.count, 0);
  const maxCount = Math.max(1, ...items.map((i) => i.count));
  const dailyBreakdown =
    items.length > 1 ||
    (items.length === 1 && items[0].sortKey && !items[0].aggregateOnly);
  const aggregateOnly =
    items.length === 1 && (items[0].aggregateOnly || !items[0].sortKey);

  return {
    items,
    total,
    maxCount,
    hasData: items.length > 0,
    dailyBreakdown,
    aggregateOnly,
  };
}

function normalizeRecognitionTrend(data) {
  return normalizeTrendPoints(extractTrendRawPoints(data));
}

function toTrendDateKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => (n < 10 ? `0${n}` : n);
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 按近 N 天或全部筛选趋势点（range: 7 | 30 | 'all'） */
function filterRecognitionTrendByRange(items, range) {
  const list = (items || []).slice();
  if (!range || range === 'all') {
    const total = list.reduce((s, i) => s + i.count, 0);
    const maxCount = Math.max(1, ...list.map((i) => i.count));
    return { items: list, total, maxCount, hasData: list.length > 0 };
  }

  const days = Number(range);
  if (!days || Number.isNaN(days)) {
    return filterRecognitionTrendByRange(list, 'all');
  }

  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - (days - 1));
  const startKey = toTrendDateKey(start);

  const filtered = list.filter((item) => item.sortKey && item.sortKey >= startKey);
  const total = filtered.reduce((s, i) => s + i.count, 0);
  const maxCount = Math.max(1, ...filtered.map((i) => i.count), 1);
  return {
    items: filtered,
    total,
    maxCount,
    hasData: filtered.length > 0,
  };
}

/** 从识别记录列表按自然日汇总（统计接口未返回按日数据时的备选） */
function buildRecognitionTrendFromRecords(records) {
  const map = {};
  (records || []).forEach((item) => {
    const iso = item.created_at || item.createdAt;
    if (!iso) return;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return;
    const p = (n) => (n < 10 ? `0${n}` : n);
    const key = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    map[key] = (map[key] || 0) + 1;
  });
  const points = Object.keys(map)
    .sort()
    .map((date) => ({ date, count: map[date] }));
  return normalizeTrendPoints(points);
}

function normalizeClassDistribution(data) {
  const rawItems = toStatItems(data);
  const total = rawItems.reduce((s, item) => s + (item.count != null ? item.count : 0), 0);

  return rawItems.map((item) => {
    const name = item.major_class_name || item.name || '-';
    const count = item.count != null ? item.count : 0;
    let pctNum;
    const rawPct = item.percentage != null ? item.percentage : item.pct;
    if (rawPct != null && rawPct !== '') {
      pctNum = Number(rawPct);
      if (Number.isNaN(pctNum)) {
        pctNum = calcPctFromCount(count, total);
      } else if (pctNum <= 1) {
        pctNum *= 100;
      }
    } else {
      pctNum = calcPctFromCount(count, total);
    }
    const visiblePct = count > 0 && pctNum === 0 ? 3 : pctNum;

    return attachMajorClassStyle({
      name,
      majorClassName: name,
      count,
      pct: formatPct(pctNum / 100),
      barWidth: `${Math.min(100, Math.max(0, visiblePct))}%`,
    });
  });
}

function normalizeModelAccuracyStats(data) {
  if (!data || typeof data !== 'object') return null;
  return {
    modelName: data.model_name || data.name || pickName(data.model, ['name']) || '-',
    train: accStatBar(data.train_acc),
    val: accStatBar(data.val_acc),
    test: accStatBar(data.test_acc),
  };
}

function normalizeTopClasses(data) {
  const items = toStatItems(data);
  return items.map((item, index) => {
    const rank = item.rank != null ? item.rank : index + 1;
    const majorClassName =
      item.major_class_name || pickName(item.major_class, ['name']) || item.major_class || '';
    let rankStyle = 'normal';
    if (rank === 1) rankStyle = 'gold';
    else if (rank === 2) rankStyle = 'silver';
    else if (rank === 3) rankStyle = 'bronze';

    return attachMajorClassStyle({
      rank,
      rankStyle,
      name: item.category_name || item.name || item.fine_class_name || '-',
      majorClassName,
      count: item.count != null ? item.count : 0,
      isLast: index === items.length - 1,
    });
  });
}

const CONFUSION_CLASS_NAMES = {
  plastic_bottle: { zh: '塑料瓶', short: 'plastic' },
  cardboard: { zh: '纸箱', short: 'cardboard' },
  glass: { zh: '玻璃瓶', short: 'glass' },
  metal: { zh: '金属罐', short: 'metal' },
  paper: { zh: '纸张', short: 'paper' },
  battery: { zh: '电池', short: 'battery' },
  bulb: { zh: '灯泡', short: 'bulb' },
  fruit_peel: { zh: '果皮', short: 'peel' },
  test_fine_cat: { zh: '测试细分类', short: 'test' },
};

function formatConfusionClassLabel(code) {
  const key = String(code || '').trim();
  if (!key) return '-';
  const item = CONFUSION_CLASS_NAMES[key];
  if (item) return `${item.zh}（${item.short}）`;
  const short = key.includes('_') ? key.split('_')[0] : key;
  return `${key}（${short}）`;
}

function confusionHeatColor(intensity, val) {
  if (!val) return '#f5f7fa';
  const t = Math.min(1, Math.max(0, intensity));
  const alpha = 0.14 + t * 0.86;
  return `rgba(64, 150, 255, ${alpha.toFixed(2)})`;
}

function normalizeConfusionMatrix(data) {
  if (!data || typeof data !== 'object') {
    return {
      hasData: false,
      colLabels: [],
      rows: [],
      modelName: '',
      evaluatedAtText: '',
      footerText: '',
    };
  }
  const cm = data.confusion_matrix || data;
  const labels = cm.labels || [];
  const matrix = cm.matrix || [];
  if (!labels.length || !matrix.length) {
    return {
      hasData: false,
      colLabels: [],
      rows: [],
      modelName: '',
      evaluatedAtText: '',
      footerText: '',
    };
  }

  let maxVal = 1;
  matrix.forEach((row) => {
    (row || []).forEach((v) => {
      if (v > maxVal) maxVal = v;
    });
  });

  const colLabels = labels.map((code) => ({
    code,
    displayLabel: formatConfusionClassLabel(code),
  }));

  const rows = labels.map((rowCode, i) => {
    const rowDisplay = formatConfusionClassLabel(rowCode);
    return {
      rowCode,
      rowLabel: rowDisplay,
      cells: labels.map((colCode, j) => {
        const val = matrix[i] && matrix[i][j] != null ? matrix[i][j] : 0;
        const intensity = maxVal > 0 ? val / maxVal : 0;
        const colDisplay = formatConfusionClassLabel(colCode);
        const isDiag = i === j;
        let tapDetail;
        if (isDiag) {
          tapDetail = `${rowDisplay} 预测为 ${colDisplay}：${val} 次（正确分类）`;
        } else if (val > 0) {
          tapDetail = `真实类别 ${rowDisplay}，被预测为 ${colDisplay}：${val} 次`;
        } else {
          tapDetail = `真实类别 ${rowDisplay}，被预测为 ${colDisplay}：0 次`;
        }
        return {
          colCode,
          colLabel: colDisplay,
          val,
          intensity,
          isDiag,
          tapDetail,
          bgColor: confusionHeatColor(intensity, val),
        };
      }),
    };
  });

  const modelName =
    data.model_name || data.name || pickName(data.model, ['name']) || '';
  const evaluatedAtText = formatTime(data.evaluated_at) || '';
  const footerParts = [];
  if (modelName) footerParts.push(`模型：${modelName}`);
  if (evaluatedAtText) footerParts.push(`评估时间：${evaluatedAtText}`);

  return {
    hasData: true,
    labels,
    colLabels,
    rows,
    maxVal,
    modelName,
    evaluatedAtText,
    footerText: footerParts.join('  |  '),
  };
}

function formatConfusionMatrixStats(data) {
  const normalized = normalizeConfusionMatrix(data);
  if (!normalized.hasData) return '';
  return formatEvaluationText(data).matrixText;
}

function toConfidencePercent(value) {
  if (value == null || value === '') return { text: '', num: 0 };
  const n = Number(value);
  if (Number.isNaN(n)) return { text: String(value), num: 0 };
  const num = n > 1 ? n : n * 100;
  return { text: `${num.toFixed(1)}%`, num: Math.min(100, Math.max(0, num)) };
}

function normalizeRecord(item) {
  if (!item) return null;
  const img = item.image_url || item.image_path || item.image;
  const effectiveCat = item.effective_category || item.predicted_category || null;
  const predictedCat = item.predicted_category || null;
  const effectiveMajor = item.effective_major_class || item.major_class || null;
  const fine =
    pickName(effectiveCat, ['name']) ||
    item.fine_class_name ||
    item.predicted_category_name ||
    item.category_name ||
    '';
  const predictedFine =
    pickName(predictedCat, ['name']) ||
    item.predicted_category_name ||
    item.fine_class_name ||
    '';
  const major =
    pickName(effectiveMajor, ['name']) ||
    pickName(effectiveCat && effectiveCat.major_class, ['name']) ||
    item.major_class_name ||
    pickName(item.major_class, ['name']) ||
    item.major_class ||
    '';
  const predictedMajor =
    pickName(predictedCat && predictedCat.major_class, ['name']) ||
    pickName(item.major_class, ['name']) ||
    item.major_class_name ||
    '';
  const isCorrected = !!item.is_corrected;
  const conf = toConfidencePercent(item.confidence);
  return attachMajorClassStyle({
    id: item.id,
    timeText: formatTime(item.created_at),
    timeRelative: formatRelativeTime(item.created_at),
    confidence: conf.text,
    confidenceNum: Math.round(conf.num),
    fineClassName: fine,
    majorClassName: major,
    predictedFineClassName: predictedFine,
    predictedMajorClassName: predictedMajor,
    isCorrected,
    correctedAtText: isCorrected ? formatTime(item.corrected_at) : '',
    correctedByUsername: item.corrected_by_username || '',
    imageUrl: mediaUrl(img),
    source: item.source || '',
    categoryId:
      pickName(effectiveCat, ['id']) ||
      item.category_id ||
      pickName(item.predicted_category, ['id']) ||
      '',
    description:
      pickName(effectiveCat, ['description']) ||
      item.description ||
      pickName(item.predicted_category, ['description']) ||
      '',
    disposalTip:
      pickName(effectiveCat, ['disposal_tip']) ||
      item.disposal_tip ||
      pickName(item.predicted_category, ['disposal_tip']) ||
      '',
  });
}

function normalizeRecognizeResult(data) {
  if (!data) return null;
  const effectiveCat = data.effective_category || data.predicted_category || null;
  const major =
    data.major_class_name ||
    pickName(data.effective_major_class, ['name']) ||
    pickName(data.major_class, ['name']) ||
    data.major_class ||
    '';
  const fine =
    pickName(effectiveCat, ['name']) ||
    data.fine_class_name ||
    data.fine_class ||
    pickName(data.predicted_category, ['name']) ||
    data.category_name ||
    '';
  const top3 = data.top3 || data.top3_json || data.top_3 || [];
  const firstTop = Array.isArray(top3) && top3.length ? top3[0] : null;
  const categoryId =
    pickName(effectiveCat, ['id']) ||
    data.category_id ||
    (firstTop && (firstTop.class_id || firstTop.category_id)) ||
    '';
  const top3List = (Array.isArray(top3) ? top3 : []).map((t, i) => {
    const name = t.class || t.name || t.category_name || t.fine_class || '-';
    const itemMajor =
      t.major_class_name ||
      pickName(t.major_class, ['name']) ||
      t.major_class ||
      (i === 0 ? major : '');
    const styled = attachMajorClassStyle({ majorClassName: itemMajor });
    const c = toConfidencePercent(t.confidence);
    return {
      rank: i + 1,
      name,
      majorClassName: styled.majorClassName,
      majorClassCode: styled.majorClassCode,
      confidence: c.text,
      confidenceNum: Math.round(c.num),
    };
  });
  const conf = toConfidencePercent(data.confidence);
  return attachMajorClassStyle({
    recordId: data.record_id || data.id,
    majorClassName: major,
    fineClassName: fine,
    categoryId,
    isCorrected: !!data.is_corrected,
    predictedFineClassName: pickName(data.predicted_category, ['name']) || '',
    predictedMajorClassName:
      pickName(data.predicted_category && data.predicted_category.major_class, ['name']) ||
      pickName(data.major_class, ['name']) ||
      '',
    confidence: conf.text,
    confidenceNum: Math.round(conf.num),
    top3List,
    inferenceMs: data.inference_ms,
    imageUrl: mediaUrl(data.image_url || data.image_path),
    raw: data,
  });
}

module.exports = {
  formatTime,
  formatRelativeTime,
  normalizeCategory,
  normalizeAdminCategory,
  sortAdminCategories,
  categoryPickerLabel,
  normalizeMajorClass,
  normalizeSample,
  normalizeSampleStats,
  normalizeModel,
  formatEvaluationText,
  normalizeModelEvaluation,
  formatAcc,
  normalizeClassDistribution,
  normalizeRecognitionTrend,
  filterRecognitionTrendByRange,
  buildRecognitionTrendFromRecords,
  normalizeModelAccuracyStats,
  normalizeTopClasses,
  normalizeConfusionMatrix,
  formatConfusionMatrixStats,
  normalizeRecord,
  normalizeRecognizeResult,
};
