import { API_BASE_URL, USE_MOCK } from '../config/env.js';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens
} from '../utils/tokenStorage.js';

class ApiService {
  constructor() {
    this.token = getAccessToken();
    this._refreshPromise = null;
    this._mockCorrectedRecords = new Map();
  }

  async withMock(name, apiCall, mockCall) {
    try {
      return await apiCall();
    } catch (error) {
      if (USE_MOCK) {
        console.warn(`[${name}] API调用失败，使用模拟数据`, error);
        return mockCall(error);
      }
      console.error(`[${name}] API调用失败`, error);
      throw error;
    }
  }

  normalizeCategoryPayload(categoryData) {
    const { major_class, ...rest } = categoryData;
    const payload = { ...rest };
    if (major_class != null) {
      payload.major_class_id = major_class;
    }
    return payload;
  }

  /** 登录成功后保存 access + refresh */
  setAuthTokens(access, refresh) {
    this.token = access;
    setTokens(access, refresh);
  }

  /** 兼容旧调用：仅更新 access */
  setToken(token) {
    if (token) {
      this.token = token;
      setTokens(token, getRefreshToken());
    } else {
      this.clearAuth();
    }
  }

  clearAuth() {
    this.token = null;
    clearTokens();
  }

  getHeaders(extra = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...extra
    };
    const access = this.token || getAccessToken();
    if (access) {
      headers.Authorization = `Bearer ${access}`;
    }
    return headers;
  }

  async refreshAccessToken() {
    const refresh = getRefreshToken();
    if (!refresh) {
      throw new Error('无刷新令牌');
    }
    if (this._refreshPromise) {
      return this._refreshPromise;
    }
    this._refreshPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh })
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || 'Token 刷新失败');
        }
        const access = data.data?.access;
        if (!access) {
          throw new Error('Token 刷新失败');
        }
        const newRefresh = data.data?.refresh || refresh;
        this.setAuthTokens(access, newRefresh);
        return access;
      } finally {
        this._refreshPromise = null;
      }
    })();
    return this._refreshPromise;
  }

  async fetchJson(url, config = {}, retried = false) {
    const response = await fetch(url, config);
    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      if (response.status === 404) {
        data = { message: '接口不存在 (404)，请确认后端已更新并重启服务' };
      } else if (text.trimStart().startsWith('<')) {
        data = { message: `服务器返回非 JSON 响应 (${response.status})` };
      } else {
        data = { message: text || '响应解析失败' };
      }
    }

    if (response.status === 401 && !retried && getRefreshToken()) {
      try {
        await this.refreshAccessToken();
        const retryHeaders = {
          ...config.headers,
          Authorization: `Bearer ${this.token}`
        };
        return this.fetchJson(url, { ...config, headers: retryHeaders }, true);
      } catch {
        this.clearAuth();
        throw new Error('登录已过期，请重新登录');
      }
    }

    if (!response.ok) {
      const err = new Error(data.message || '请求失败');
      err.status = response.status;
      err.code = data.code;
      throw err;
    }

    return data;
  }

  async request(endpoint, options = {}, retried = false) {
    const url = `${API_BASE_URL}${endpoint}`;
    const config = {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...options.headers
      }
    };

    if (options.body && typeof options.body === 'object' && !(options.body instanceof FormData)) {
      config.body = JSON.stringify(options.body);
    }

    try {
      return await this.fetchJson(url, config, retried);
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

  async healthCheck() {
    return this.request('/api/v1/health/');
  }

  async login(username, password) {
    return this.withMock(
      'login',
      () => this.request('/api/v1/auth/login/', {
        method: 'POST',
        body: { username, password }
      }),
      () => this.getMockLoginResult(username, password)
    );
  }

  async register(userData) {
    return this.withMock(
      'register',
      () => this.request('/api/v1/auth/register/', {
        method: 'POST',
        body: userData
      }),
      () => ({ code: 0, message: '注册成功', data: {} })
    );
  }

  async refreshToken() {
    const access = await this.refreshAccessToken();
    return { code: 0, message: 'ok', data: { access } };
  }

  async getCurrentUser() {
    return this.withMock(
      'getCurrentUser',
      () => this.request('/api/v1/auth/me/'),
      () => {
        const token = getAccessToken();
        if (token && token.startsWith('mock_')) {
          const role = token.includes('admin') ? 'admin' : 'user';
          const username = token.split('_')[1] || 'testuser';
          return {
            code: 0,
            message: 'success',
            data: {
              id: 1,
              username: username,
              email: `${username}@example.com`,
              role: role
            }
          };
        }
        throw new Error('未登录');
      }
    );
  }

  getMockLoginResult(username, password) {
    const mockUsers = [
      { username: 'testuser', password: '123456', role: 'user' },
      { username: 'admin', password: 'admin123', role: 'admin' },
      { username: 'zivisj', password: '6666yyyy', role: 'admin' }
    ];

    const user = mockUsers.find(u => u.username === username && u.password === password);

    if (user) {
      return {
        code: 0,
        message: '登录成功',
        data: {
          refresh: `mock_refresh_${user.username}`,
          access: `mock_access_${user.role}_${user.username}`,
          user: {
            id: 1,
            username: user.username,
            email: `${user.username}@example.com`,
            role: user.role
          }
        }
      };
    }

    throw new Error('用户名或密码错误');
  }

  async recognizeImage(file, source = 'upload') {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('source', source);

    return this.withMock(
      'recognizeImage',
      async () => {
        const access = this.token || getAccessToken();
        const headers = {};
        if (access) {
          headers.Authorization = `Bearer ${access}`;
        }
        return this.fetchJson(`${API_BASE_URL}/api/v1/recognize/`, {
          method: 'POST',
          headers,
          body: formData
        });
      },
      () => this.getMockRecognitionResult()
    );
  }

  getMockRecognitionResult() {
    const wasteTypes = [
      {
        major_class: '可回收垃圾',
        major_class_code: 'recyclable',
        fine_class: '塑料瓶',
        fine_class_code: 'plastic_bottle',
        confidence: 0.92,
        top3: [
          { class: '塑料瓶', class_id: 1, code: 'plastic_bottle', confidence: 0.92 },
          { class: '塑料容器', class_id: 2, code: 'plastic_container', confidence: 0.05 },
          { class: '玻璃瓶', class_id: 3, code: 'glass_bottle', confidence: 0.02 }
        ],
        disposal_tip: '请将塑料瓶清洗干净后压扁投放，瓶盖可一并投入。'
      },
      {
        major_class: '厨余垃圾',
        major_class_code: 'kitchen',
        fine_class: '剩菜剩饭',
        fine_class_code: 'leftovers',
        confidence: 0.88,
        top3: [
          { class: '剩菜剩饭', class_id: 4, code: 'leftovers', confidence: 0.88 },
          { class: '果皮果核', class_id: 5, code: 'fruit_peel', confidence: 0.07 },
          { class: '菜叶菜根', class_id: 6, code: 'vegetable_waste', confidence: 0.04 }
        ],
        disposal_tip: '请将剩菜剩饭沥干水分后投放，避免混入塑料袋。'
      },
      {
        major_class: '有害垃圾',
        major_class_code: 'hazardous',
        fine_class: '废电池',
        fine_class_code: 'battery',
        confidence: 0.95,
        top3: [
          { class: '废电池', class_id: 7, code: 'battery', confidence: 0.95 },
          { class: '废灯管', class_id: 8, code: 'light_bulb', confidence: 0.03 },
          { class: '过期药品', class_id: 9, code: 'expired_medicine', confidence: 0.01 }
        ],
        disposal_tip: '请将废电池放入专门的有害垃圾桶，切勿随意丢弃。'
      },
      {
        major_class: '其他垃圾',
        major_class_code: 'other',
        fine_class: '一次性餐具',
        fine_class_code: 'disposable_tableware',
        confidence: 0.90,
        top3: [
          { class: '一次性餐具', class_id: 10, code: 'disposable_tableware', confidence: 0.90 },
          { class: '餐巾纸', class_id: 11, code: 'napkin', confidence: 0.06 },
          { class: '塑料袋', class_id: 12, code: 'plastic_bag', confidence: 0.03 }
        ],
        disposal_tip: '一次性餐具请尽量保持干燥后投放。'
      }
    ];

    const randomIndex = Math.floor(Math.random() * wasteTypes.length);
    const result = wasteTypes[randomIndex];

    return {
      code: 0,
      message: '识别成功',
      data: {
        record_id: Date.now(),
        major_class: result.major_class,
        major_class_code: result.major_class_code,
        fine_class: result.fine_class,
        fine_class_code: result.fine_class_code,
        confidence: result.confidence,
        top3: result.top3,
        inference_ms: Math.floor(Math.random() * 100 + 50),
        mock: true,
        predicted_category: {
          id: randomIndex + 1,
          name: result.fine_class,
          code: result.fine_class_code,
          description: `这是${result.major_class}中的${result.fine_class}`,
          disposal_tip: result.disposal_tip,
          is_active: true,
          major_class: {
            id: randomIndex + 1,
            name: result.major_class,
            code: result.major_class_code
          }
        }
      }
    };
  }

  async getCategories({ majorClassId } = {}) {
    return this.withMock(
      'getCategories',
      () => {
        let url = '/api/v1/categories/';
        if (majorClassId) {
          url += `?major_class_id=${majorClassId}`;
        }
        return this.request(url);
      },
      () => this.getMockCategories('', majorClassId)
    );
  }

  async searchCategories(query) {
    return this.withMock(
      'searchCategories',
      () => this.request(`/api/v1/categories/search/?q=${encodeURIComponent(query)}`),
      () => this.getMockCategories(query)
    );
  }

  async getCategoryById(id) {
    return this.withMock(
      'getCategoryById',
      async () => {
        const data = await this.getCategories();
        const list = data.data || [];
        const category = list.find((c) => c.id === Number(id));
        if (!category) {
          throw new Error('未找到该分类');
        }
        return { code: 0, message: 'success', data: category };
      },
      () => {
        const all = this.getMockCategories().data;
        const category = all.find((c) => c.id === Number(id));
        if (!category) throw new Error('未找到该分类');
        return { code: 0, message: 'success', data: category };
      }
    );
  }

  getMockCategories(query = '', majorClassId = null) {
    const categories = [
      {
        id: 1,
        name: '塑料瓶',
        code: 'plastic_bottle',
        description: '各种塑料饮料瓶、矿泉水瓶等',
        disposal_tip: '请将塑料瓶清洗干净后压扁投放，瓶盖可一并投入。',
        is_active: true,
        major_class: { id: 1, name: '可回收垃圾', code: 'recyclable' }
      },
      {
        id: 2,
        name: '塑料容器',
        code: 'plastic_container',
        description: '塑料饭盒、塑料盆、塑料桶等',
        disposal_tip: '请清洗干净后投放。',
        is_active: true,
        major_class: { id: 1, name: '可回收垃圾', code: 'recyclable' }
      },
      {
        id: 3,
        name: '玻璃瓶',
        code: 'glass_bottle',
        description: '各种玻璃饮料瓶、调料瓶等',
        disposal_tip: '请将玻璃瓶清洗干净后投放，注意防止破碎。',
        is_active: true,
        major_class: { id: 1, name: '可回收垃圾', code: 'recyclable' }
      },
      {
        id: 4,
        name: '剩菜剩饭',
        code: 'leftovers',
        description: '餐桌上剩下的饭菜、骨头等',
        disposal_tip: '请将剩菜剩饭沥干水分后投放，避免混入塑料袋。',
        is_active: true,
        major_class: { id: 2, name: '厨余垃圾', code: 'kitchen' }
      },
      {
        id: 5,
        name: '果皮果核',
        code: 'fruit_peel',
        description: '苹果皮、香蕉皮、西瓜皮、果核等',
        disposal_tip: '请将果皮果核沥干水分后投放。',
        is_active: true,
        major_class: { id: 2, name: '厨余垃圾', code: 'kitchen' }
      },
      {
        id: 6,
        name: '菜叶菜根',
        code: 'vegetable_waste',
        description: '各种蔬菜的叶子、根茎等',
        disposal_tip: '请将菜叶菜根沥干水分后投放。',
        is_active: true,
        major_class: { id: 2, name: '厨余垃圾', code: 'kitchen' }
      },
      {
        id: 7,
        name: '废电池',
        code: 'battery',
        description: '各种干电池、蓄电池等',
        disposal_tip: '请将废电池放入专门的有害垃圾桶，切勿随意丢弃。',
        is_active: true,
        major_class: { id: 3, name: '有害垃圾', code: 'hazardous' }
      },
      {
        id: 8,
        name: '废灯管',
        code: 'light_bulb',
        description: '荧光灯管、节能灯等',
        disposal_tip: '请小心轻放，放入专门的有害垃圾桶。',
        is_active: true,
        major_class: { id: 3, name: '有害垃圾', code: 'hazardous' }
      },
      {
        id: 9,
        name: '过期药品',
        code: 'expired_medicine',
        description: '过期的药品、药片、药瓶等',
        disposal_tip: '请将过期药品连同包装一起放入有害垃圾桶。',
        is_active: true,
        major_class: { id: 3, name: '有害垃圾', code: 'hazardous' }
      },
      {
        id: 10,
        name: '一次性餐具',
        code: 'disposable_tableware',
        description: '一次性筷子、一次性饭盒、塑料叉子等',
        disposal_tip: '一次性餐具请尽量保持干燥后投放。',
        is_active: true,
        major_class: { id: 4, name: '其他垃圾', code: 'other' }
      },
      {
        id: 11,
        name: '餐巾纸',
        code: 'napkin',
        description: '用过的餐巾纸、卫生纸等',
        disposal_tip: '请将餐巾纸尽量拧干后投放。',
        is_active: true,
        major_class: { id: 4, name: '其他垃圾', code: 'other' }
      },
      {
        id: 12,
        name: '塑料袋',
        code: 'plastic_bag',
        description: '各种塑料袋、保鲜膜等',
        disposal_tip: '请将塑料袋尽量压扁后投放。',
        is_active: true,
        major_class: { id: 4, name: '其他垃圾', code: 'other' }
      }
    ];

    let result = categories;

    if (majorClassId) {
      result = result.filter(cat => cat.major_class.id === Number(majorClassId));
    }

    if (query) {
      const lowerQuery = query.toLowerCase();
      result = result.filter(cat =>
        cat.name.toLowerCase().includes(lowerQuery) ||
        cat.description.toLowerCase().includes(lowerQuery) ||
        cat.major_class.name.toLowerCase().includes(lowerQuery)
      );
    }

    return { code: 0, message: 'success', data: result };
  }

  async getRecords({ page = 1, pageSize = 10 } = {}) {
    return this.withMock(
      'getRecords',
      () => {
        const params = new URLSearchParams({
          page: String(page),
          page_size: String(pageSize)
        });
        return this.request(`/api/v1/records/?${params.toString()}`);
      },
      () => this.getMockRecords(page, pageSize)
    );
  }

  async fetchAllRecords({ pageSize = 100, maxPages = 50 } = {}) {
    const all = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= maxPages) {
      const res = await this.getRecords({ page, pageSize });
      const payload = res.data || {};
      const batch = payload.results || [];
      all.push(...batch);
      const count = payload.count ?? batch.length;
      totalPages = Math.max(1, Math.ceil(count / pageSize));
      if (!batch.length) break;
      page += 1;
    }

    return all;
  }

  async getRecordDetail(id) {
    return this.withMock(
      'getRecordDetail',
      () => this.request(`/api/v1/records/${id}/`),
      () => this.getMockRecordDetail(id)
    );
  }

  async correctRecord(id, categoryId) {
    return this.withMock(
      'correctRecord',
      () =>
        this.request(`/api/v1/records/${id}/correct/`, {
          method: 'POST',
          body: { category_id: Number(categoryId) }
        }),
      () => this.getMockCorrectRecord(id, categoryId)
    );
  }

  async deleteRecord(id) {
    return this.withMock(
      'deleteRecord',
      async () => {
        try {
          return await this.request(`/api/v1/records/${id}/`, { method: 'DELETE' });
        } catch (error) {
          // 部分后端版本 detail 仅支持 GET，405 时回退到 bulk-delete
          if (error.status === 405) {
            return this.request('/api/v1/records/bulk-delete/', {
              method: 'POST',
              body: { ids: [Number(id)] }
            });
          }
          throw error;
        }
      },
      () => ({
        code: 0,
        message: '识别记录已删除',
        data: { id: Number(id) }
      })
    );
  }

  async bulkDeleteRecords({ ids, all } = {}) {
    const body = all ? { all: true } : { ids };
    return this.withMock(
      'bulkDeleteRecords',
      () =>
        this.request('/api/v1/records/bulk-delete/', {
          method: 'POST',
          body
        }),
      () => ({
        code: 0,
        message: `已删除 ${all ? '全部' : ids?.length || 0} 条记录`,
        data: {
          deleted: all ? 5 : ids?.length || 0,
          ids: ids || []
        }
      })
    );
  }

  async getClassDistribution(start, end) {
    return this.withMock(
      'getClassDistribution',
      async () => {
        let url = '/api/v1/stats/class-distribution/';
        if (start || end) {
          const params = new URLSearchParams();
          if (start) params.append('start', start);
          if (end) params.append('end', end);
          url += `?${params.toString()}`;
        }
        return this.request(url);
      },
      () => this.getMockClassDistribution()
    );
  }

  buildQuery(params = {}) {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        sp.append(key, String(value));
      }
    });
    const query = sp.toString();
    return query ? `?${query}` : '';
  }

  async getRecognitionTrend(granularity = 'day', { start, end } = {}) {
    return this.withMock(
      'getRecognitionTrend',
      () => {
        let url = `/api/v1/stats/recognition-trend/?granularity=${granularity}`;
        if (start) url += `&start=${start}`;
        if (end) url += `&end=${end}`;
        return this.request(url);
      },
      () => this.getMockRecognitionTrend(granularity, { start, end })
    );
  }

  async getConfusionMatrix(modelId) {
    return this.withMock(
      'getConfusionMatrix',
      () => {
        const q = modelId ? `?model_id=${modelId}` : '';
        return this.request(`/api/v1/stats/confusion-matrix${q}`);
      },
      () => ({
        code: 0,
        message: 'ok',
        data: {
          model_id: 1,
          model_name: 'mock-demo-v1',
          confusion_matrix: {
            labels: ['塑料瓶', '废纸'],
            matrix: [[45, 2], [1, 38]]
          },
          report_json: { accuracy: 0.9 },
          evaluated_at: new Date().toISOString()
        }
      })
    );
  }

  async getTopClasses(n = 5, { start, end } = {}) {
    return this.withMock(
      'getTopClasses',
      () => {
        let url = `/api/v1/stats/top-classes/?n=${n}`;
        if (start) url += `&start=${start}`;
        if (end) url += `&end=${end}`;
        return this.request(url);
      },
      () => ({
        code: 0,
        message: 'ok',
        data: {
          n: 5,
          items: [
            { category_id: 1, name: '塑料瓶', code: 'plastic_bottle', major_class: '可回收垃圾', count: 42 },
            { category_id: 4, name: '剩菜剩饭', code: 'leftovers', major_class: '厨余垃圾', count: 35 },
            { category_id: 7, name: '废电池', code: 'battery', major_class: '有害垃圾', count: 18 },
            { category_id: 10, name: '一次性餐具', code: 'disposable_tableware', major_class: '其他垃圾', count: 12 },
            { category_id: 3, name: '玻璃瓶', code: 'glass_bottle', major_class: '可回收垃圾', count: 8 }
          ]
        }
      })
    );
  }

  async getCorrectionSummary({ start, end } = {}) {
    return this.withMock(
      'getCorrectionSummary',
      () => {
        let url = '/api/v1/stats/correction-summary/';
        if (start || end) {
          const params = new URLSearchParams();
          if (start) params.append('start', start);
          if (end) params.append('end', end);
          url += `?${params.toString()}`;
        }
        return this.request(url);
      },
      () => this.getMockCorrectionSummary()
    );
  }

  getMockCorrectionSummary() {
    return {
      code: 0,
      message: 'ok',
      data: {
        total_recognitions: 120,
        corrected_count: 8,
        misclassified_count: 8,
        correction_rate: 0.0667,
        top_mispredicted_categories: [
          {
            category_id: 1,
            name: '塑料瓶',
            code: 'plastic_bottle',
            major_class: '可回收垃圾',
            count: 3,
          },
          {
            category_id: 4,
            name: '剩菜剩饭',
            code: 'leftovers',
            major_class: '厨余垃圾',
            count: 2,
          },
        ],
        top_corrected_to_categories: [
          {
            category_id: 2,
            name: '纸箱',
            code: 'cardboard',
            major_class: '可回收垃圾',
            count: 4,
          },
          {
            category_id: 5,
            name: '果皮果核',
            code: 'fruit_peel',
            major_class: '厨余垃圾',
            count: 2,
          },
        ],
        correction_pairs: [
          {
            from_name: '塑料瓶',
            from_code: 'plastic_bottle',
            to_name: '纸箱',
            to_code: 'cardboard',
            count: 3,
          },
          {
            from_name: '剩菜剩饭',
            from_code: 'leftovers',
            to_name: '果皮果核',
            to_code: 'fruit_peel',
            count: 2,
          },
        ],
      },
    };
  }

  async getAdminMajorClasses({ page = 1, pageSize = 50 } = {}) {
    return this.request(
      `/api/v1/admin/major-classes${this.buildQuery({ page, page_size: pageSize })}`
    );
  }

  async getMajorClassDetail(id) {
    return this.request(`/api/v1/admin/major-classes/${id}/`);
  }

  async createMajorClass(data) {
    return this.request('/api/v1/admin/major-classes/', {
      method: 'POST',
      body: data
    });
  }

  async updateMajorClass(id, data) {
    return this.request(`/api/v1/admin/major-classes/${id}/`, {
      method: 'PATCH',
      body: data
    });
  }

  async deleteMajorClass(id) {
    return this.request(`/api/v1/admin/major-classes/${id}/`, {
      method: 'DELETE'
    });
  }

  async getAdminCategories({ page = 1, pageSize = 20, majorClassId, isActive } = {}) {
    return this.request(
      `/api/v1/admin/categories${this.buildQuery({
        page,
        page_size: pageSize,
        major_class_id: majorClassId,
        is_active: isActive
      })}`
    );
  }

  async getAdminCategoryDetail(id) {
    return this.request(`/api/v1/admin/categories/${id}/`);
  }

  async toggleCategoryActive(id, isActive) {
    return this.updateCategory(id, { is_active: isActive });
  }

  async getAdminSamples({ page = 1, pageSize = 20, categoryId, split, source } = {}) {
    return this.request(
      `/api/v1/admin/samples${this.buildQuery({
        page,
        page_size: pageSize,
        category_id: categoryId,
        split,
        source
      })}`
    );
  }

  async fetchAllSamples({ pageSize = 100, maxPages = 100, categoryId, split, source } = {}) {
    const all = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= maxPages) {
      const res = await this.getAdminSamples({
        page,
        pageSize,
        categoryId,
        split,
        source,
      });
      const payload = res.data || {};
      const batch = payload.results || [];
      all.push(...batch);
      const count = payload.count ?? batch.length;
      totalPages = Math.max(1, Math.ceil(count / pageSize));
      if (!batch.length) break;
      page += 1;
    }

    return all;
  }

  async getSampleStats() {
    return this.request('/api/v1/admin/samples/stats/');
  }

  async importSamples(samples) {
    return this.request('/api/v1/admin/samples/import/', {
      method: 'POST',
      body: { samples }
    });
  }

  async scanImportSamples({ split = 'all', source = 'algorithm_dataset', dryRun = true } = {}) {
    return this.request('/api/v1/admin/samples/scan-import/', {
      method: 'POST',
      body: {
        split,
        source,
        dry_run: dryRun,
      },
    });
  }

  async uploadSampleImages(files, { categoryId, split = 'train' } = {}) {
    const formData = new FormData();
    const list = Array.from(files || []);
    list.forEach((file) => formData.append('images', file));
    formData.append('category_id', String(categoryId));
    formData.append('split', split);

    const access = this.token || getAccessToken();
    const headers = {};
    if (access) {
      headers.Authorization = `Bearer ${access}`;
    }

    return this.fetchJson(`${API_BASE_URL}/api/v1/admin/samples/upload/`, {
      method: 'POST',
      headers,
      body: formData,
    });
  }

  async getSampleDetail(id) {
    return this.request(`/api/v1/admin/samples/${id}/`);
  }

  async fetchSampleImageBlob(imageUrl, retried = false) {
    const access = this.token || getAccessToken();
    const headers = {};
    if (access) {
      headers.Authorization = `Bearer ${access}`;
    }

    let response = await fetch(imageUrl, { headers });

    if (response.status === 401 && !retried && getRefreshToken()) {
      await this.refreshAccessToken();
      headers.Authorization = `Bearer ${this.token}`;
      response = await fetch(imageUrl, { headers });
    }

    if (!response.ok) {
      throw new Error('图片加载失败');
    }

    return response.blob();
  }

  async fetchSampleImageObjectUrl(imageUrl, retried = false) {
    const blob = await this.fetchSampleImageBlob(imageUrl, retried);
    return URL.createObjectURL(blob);
  }

  async updateSample(id, data) {
    return this.request(`/api/v1/admin/samples/${id}/`, {
      method: 'PATCH',
      body: data
    });
  }

  async deleteSample(id) {
    return this.request(`/api/v1/admin/samples/${id}/`, {
      method: 'DELETE'
    });
  }

  async bulkDeleteSamples(ids) {
    try {
      return await this.request('/api/v1/admin/samples/bulk-delete/', {
        method: 'POST',
        body: { ids }
      });
    } catch (error) {
      // 后端尚未部署 bulk-delete 时，回退为逐条 DELETE
      if (error.status === 404) {
        const results = await Promise.allSettled(
          ids.map((id) => this.deleteSample(Number(id)))
        );
        const deletedIds = ids.filter((_, index) => results[index].status === 'fulfilled');
        return {
          code: 0,
          message: 'ok',
          data: { deleted: deletedIds.length, ids: deletedIds }
        };
      }
      throw error;
    }
  }

  async getAdminModels({ page = 1, pageSize = 20, isActive } = {}) {
    return this.request(
      `/api/v1/admin/models${this.buildQuery({
        page,
        page_size: pageSize,
        is_active: isActive
      })}`
    );
  }

  async getModelDetail(id) {
    return this.request(`/api/v1/admin/models/${id}/`);
  }

  async activateModel(id) {
    return this.request(`/api/v1/admin/models/${id}/activate/`, {
      method: 'POST'
    });
  }

  async getModelEvaluation(id) {
    return this.request(`/api/v1/admin/models/${id}/evaluation/`);
  }

  async postModelEvaluation(id, evaluation) {
    return this.request(`/api/v1/admin/models/${id}/evaluation/`, {
      method: 'POST',
      body: evaluation
    });
  }

  async getModelAccuracy() {
    return this.withMock(
      'getModelAccuracy',
      () => this.request('/api/v1/stats/model-accuracy/'),
      () => this.getMockModelAccuracy()
    );
  }

  /** AI 分析（不走 mock，需真实后端 + Ollama） */
  async requestAi(endpoint, body = {}, { method = 'POST' } = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const controller = new AbortController();
    const timeoutMs = 300000; // 5 分钟
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const config = {
        method,
        headers: this.getHeaders(),
        signal: controller.signal,
      };
      if (method !== 'GET' && body !== undefined) {
        config.body = JSON.stringify(body);
      }
      return await this.fetchJson(url, config);
    } catch (error) {
      if (error.name === 'AbortError') {
        const err = new Error('分析超时，请稍后重试或检查 Ollama 服务');
        err.status = 504;
        throw err;
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async getAiStatus() {
    return this.requestAi('/api/v1/admin/ai/status/', undefined, { method: 'GET' });
  }

  async getAnalysisModels() {
    return this.requestAi('/api/v1/admin/ai/analysis-models/', undefined, { method: 'GET' });
  }

  async switchAnalysisModel(modelId) {
    return this.requestAi('/api/v1/admin/ai/analysis-models/switch/', { model_id: modelId });
  }

  async postDashboardAiInsights({ start, end } = {}) {
    const body = {};
    if (start) body.start = start;
    if (end) body.end = end;
    return this.requestAi('/api/v1/stats/ai-insights/', body);
  }

  async postModelAiInsights({ modelId, compareModelId } = {}) {
    const body = { model_id: modelId };
    if (compareModelId != null) body.compare_model_id = compareModelId;
    return this.requestAi('/api/v1/admin/ai/model-insights/', body);
  }

  applyMockCorrectionFields(record) {
    const stored = this._mockCorrectedRecords.get(Number(record.id));
    if (!stored) {
      return {
        ...record,
        corrected_category: null,
        corrected_major_class: null,
        effective_category: record.predicted_category,
        effective_major_class: record.major_class,
        is_corrected: false,
        corrected_at: null,
        corrected_by: null,
        corrected_by_username: null,
      };
    }
    return { ...stored };
  }

  getMockCorrectRecord(id, categoryId) {
    const categories = this.getMockCategories().data;
    const category = categories.find((c) => c.id === Number(categoryId) && c.is_active);
    if (!category) {
      const err = new Error('无效的 category_id 或该类别已停用');
      err.status = 400;
      throw err;
    }

    const base = this.getMockRecordDetail(id).data;
    const corrected = {
      ...base,
      corrected_category: category,
      corrected_major_class: category.major_class,
      effective_category: category,
      effective_major_class: category.major_class,
      is_corrected: true,
      corrected_at: new Date().toISOString(),
      corrected_by: 1,
      corrected_by_username: 'testuser',
    };
    this._mockCorrectedRecords.set(Number(id), corrected);
    return {
      code: 0,
      message: '分类已修正，并已加入样本',
      data: corrected,
    };
  }

  getMockRecords(page = 1, pageSize = 10) {
    const wasteTypes = [
      { major: '可回收垃圾', major_code: 'recyclable', fine: '塑料瓶', fine_code: 'plastic_bottle', icon: '♻️' },
      { major: '厨余垃圾', major_code: 'kitchen', fine: '剩菜剩饭', fine_code: 'leftovers', icon: '🍃' },
      { major: '有害垃圾', major_code: 'hazardous', fine: '废电池', fine_code: 'battery', icon: '⚠️' },
      { major: '其他垃圾', major_code: 'other', fine: '一次性餐具', fine_code: 'disposable_tableware', icon: '🗑️' }
    ];

    const imageIds = [100, 200, 300, 400, 500];

    const allRecords = [];
    for (let i = 1; i <= 25; i++) {
      const type = wasteTypes[(i - 1) % wasteTypes.length];
      allRecords.push({
        id: i,
        image_path: `/images/${i}.jpg`,
        image_url: `https://picsum.photos/id/${imageIds[i - 1]}/120/120`,
        predicted_category: {
          id: i,
          name: type.fine,
          code: type.fine_code,
          description: `这是${type.major}中的${type.fine}`,
          disposal_tip: '请按照分类要求正确投放。',
          is_active: true,
          major_class: { id: 1, name: type.major, code: type.major_code }
        },
        major_class: { id: 1, name: type.major, code: type.major_code },
        confidence: 0.85 + Math.random() * 0.14,
        top3_json: [
          { code: type.fine_code, class: type.fine, class_id: 1, confidence: 0.85 + Math.random() * 0.14 },
          { code: 'other1', class: '其他1', class_id: 2, confidence: 0.03 + Math.random() * 0.04 },
          { code: 'other2', class: '其他2', class_id: 3, confidence: 0.01 + Math.random() * 0.02 }
        ],
        model: 1,
        model_name: 'mock-demo-v1',
        source: 'upload',
        inference_ms: 50 + Math.floor(Math.random() * 100),
        created_at: new Date(Date.now() - i * 3600000 * 4).toISOString()
      });
    }

    const start = (page - 1) * pageSize;
    const results = allRecords
      .slice(start, start + pageSize)
      .map((record) => this.applyMockCorrectionFields(record));

    return {
      code: 0,
      message: 'success',
      data: {
        count: allRecords.length,
        next: start + pageSize < allRecords.length ? page + 1 : null,
        previous: page > 1 ? page - 1 : null,
        page,
        page_size: pageSize,
        results
      }
    };
  }

  getMockRecordDetail(id) {
    const wasteTypes = [
      { major: '可回收垃圾', major_code: 'recyclable', fine: '塑料瓶', fine_code: 'plastic_bottle', icon: '♻️' },
      { major: '厨余垃圾', major_code: 'kitchen', fine: '剩菜剩饭', fine_code: 'leftovers', icon: '🍃' },
      { major: '有害垃圾', major_code: 'hazardous', fine: '废电池', fine_code: 'battery', icon: '⚠️' },
      { major: '其他垃圾', major_code: 'other', fine: '一次性餐具', fine_code: 'disposable_tableware', icon: '🗑️' }
    ];

    const type = wasteTypes[(id - 1) % wasteTypes.length];

    const base = {
      id: id,
      image_path: `/images/${id}.jpg`,
      image_url: `https://via.placeholder.com/200?text=${encodeURIComponent(type.fine)}`,
      predicted_category: {
        id: id,
        name: type.fine,
        code: type.fine_code,
        description: `这是${type.major}中的${type.fine}`,
        disposal_tip: '请按照分类要求正确投放。',
        is_active: true,
        major_class: { id: 1, name: type.major, code: type.major_code }
      },
      major_class: { id: 1, name: type.major, code: type.major_code },
      confidence: 0.85 + Math.random() * 0.14,
      top3_json: [
        { code: type.fine_code, class: type.fine, class_id: 1, confidence: 0.85 + Math.random() * 0.14 },
        { code: 'other1', class: '其他1', class_id: 2, confidence: 0.03 + Math.random() * 0.04 },
        { code: 'other2', class: '其他2', class_id: 3, confidence: 0.01 + Math.random() * 0.02 }
      ],
      model: 1,
      model_name: 'mock-demo-v1',
      source: 'upload',
      inference_ms: 50 + Math.floor(Math.random() * 100),
      created_at: new Date(Date.now() - id * 3600000 * 4).toISOString()
    };

    return {
      code: 0,
      message: 'success',
      data: this.applyMockCorrectionFields(base),
    };
  }

  getMockClassDistribution() {
    return {
      code: 0,
      message: 'ok',
      data: {
        total: 100,
        items: [
          { major_class_id: 1, name: '可回收垃圾', code: 'recyclable', count: 45, ratio: 0.45 },
          { major_class_id: 2, name: '厨余垃圾', code: 'kitchen', count: 30, ratio: 0.30 },
          { major_class_id: 3, name: '有害垃圾', code: 'hazardous', count: 15, ratio: 0.15 },
          { major_class_id: 4, name: '其他垃圾', code: 'other', count: 10, ratio: 0.10 }
        ]
      }
    };
  }

  getMockRecognitionTrend(granularity, { start, end } = {}) {
    const dates = [];
    const today = new Date();
    const days = 30;
    for (let i = days - 1; i >= 0; i -= 1) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      dates.push({
        date: dateStr,
        count: 20 + Math.floor(Math.random() * 30),
      });
    }

    let items = dates;
    if (start || end) {
      items = dates.filter((item) => {
        if (start && item.date < start) return false;
        if (end && item.date > end) return false;
        return true;
      });
    }

    return {
      code: 0,
      message: 'ok',
      data: {
        granularity,
        items,
      },
    };
  }

  getMockModelAccuracy() {
    return {
      code: 0,
      message: 'ok',
      data: {
        model_id: 1,
        name: 'mock-demo-v1',
        train_acc: 0.95,
        val_acc: 0.92,
        test_acc: 0.90,
        is_active: true,
        trained_at: new Date().toISOString()
      }
    };
  }

  async createCategory(categoryData) {
    return this.withMock(
      'createCategory',
      () => this.request('/api/v1/admin/categories/', {
        method: 'POST',
        body: this.normalizeCategoryPayload(categoryData)
      }),
      () => this.getMockCreateCategory(categoryData)
    );
  }

  async updateCategory(id, categoryData) {
    return this.withMock(
      'updateCategory',
      () => this.request(`/api/v1/admin/categories/${id}/`, {
        method: 'PATCH',
        body: this.normalizeCategoryPayload(categoryData)
      }),
      () => this.getMockUpdateCategory(id, categoryData)
    );
  }

  async deleteCategory(id) {
    return this.withMock(
      'deleteCategory',
      () => this.request(`/api/v1/admin/categories/${id}/`, {
        method: 'DELETE'
      }),
      () => ({ code: 0, message: '删除成功' })
    );
  }

  getMockCreateCategory(categoryData) {
    const newCategory = {
      id: Date.now(),
      ...categoryData,
      is_active: categoryData.is_active !== false,
      major_class: {
        id: categoryData.major_class,
        name: this.getMajorClassName(categoryData.major_class),
        code: this.getMajorClassCode(categoryData.major_class)
      }
    };
    return { code: 0, message: '创建成功', data: newCategory };
  }

  getMockUpdateCategory(id, categoryData) {
    const categories = this.getMockCategories().data;
    const existing = categories.find(c => c.id === id);
    if (existing) {
      Object.assign(existing, categoryData, {
        major_class: {
          id: categoryData.major_class || existing.major_class?.id,
          name: this.getMajorClassName(categoryData.major_class) || existing.major_class?.name,
          code: this.getMajorClassCode(categoryData.major_class) || existing.major_class?.code
        }
      });
    }
    return { code: 0, message: '更新成功', data: existing };
  }

  getMajorClassName(id) {
    const classes = { 1: '可回收垃圾', 2: '厨余垃圾', 3: '有害垃圾', 4: '其他垃圾' };
    return classes[id] || '其他垃圾';
  }

  getMajorClassCode(id) {
    const codes = { 1: 'recyclable', 2: 'kitchen', 3: 'hazardous', 4: 'other' };
    return codes[id] || 'other';
  }
}

export const apiService = new ApiService();
export default apiService;