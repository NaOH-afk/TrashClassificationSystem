# 前端对接文档（成员1）

## 1. 服务地址

| 环境 | Base URL |
|------|----------|
| 本地开发 | `http://127.0.0.1:8000` |
| API 前缀 | `/api/v1/` |
| 交互文档 | http://127.0.0.1:8000/api/docs/ |
| 上传图片访问 | `http://127.0.0.1:8000/media/<路径>` |

后端同学启动命令（Conda 环境名自行替换）：

```bash
conda activate <你的环境>
cd D:\TrashClassificationSystem
pip install -r requirements.txt
python manage.py load_garbage_seed
python manage.py runserver
```

---

## 2. 统一响应格式

所有 JSON 接口（含错误）：

```json
{
  "code": 0,
  "message": "ok",
  "data": { }
}
```

| code | 含义 |
|------|------|
| `0` | 成功 |
| 非 0 | 失败（常与 HTTP 状态码一致，如 400、401、403） |

列表分页时 `data` 结构：

```json
{
  "count": 100,
  "next": "http://...?page=2",
  "previous": null,
  "page": 1,
  "page_size": 20,
  "results": []
}
```

---

## 3. JWT 认证

### 请求头

```
Authorization: Bearer <access_token>
```

### 注册

`POST /api/v1/auth/register/`

```json
{
  "username": "user01",
  "email": "a@b.com",
  "password": "yourpassword",
  "password_confirm": "yourpassword"
}
```

### 登录

`POST /api/v1/auth/login/`

```json
{
  "username": "user01",
  "password": "yourpassword"
}
```

成功 `data`：

```json
{
  "access": "<JWT>",
  "refresh": "<JWT>",
  "user": { "id": 1, "username": "user01", "email": "", "role": "user" }
}
```

### 刷新 Token

`POST /api/v1/auth/refresh/`

```json
{ "refresh": "<refresh_token>" }
```

### 当前用户

`GET /api/v1/auth/me/`（需 Bearer）

---

## 4. 用户端接口一览

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| GET | `/api/v1/health/` | 否 | 健康检查 |
| POST | `/api/v1/auth/register/` | 否 | 注册 |
| POST | `/api/v1/auth/login/` | 否 | 登录 |
| POST | `/api/v1/auth/refresh/` | 否 | 刷新 token |
| GET | `/api/v1/auth/me/` | 是 | 当前用户 |
| GET | `/api/v1/categories/` | 否 | 细分类列表，`?major_class_id=` |
| GET | `/api/v1/categories/search/?q=` | 否 | 名称模糊搜索 |
| POST | `/api/v1/recognize/` | 可选 | 图片识别（见下） |
| GET | `/api/v1/records/` | 是 | 我的识别历史，`?page=&page_size=&start=&end=` |
| GET | `/api/v1/records/{id}/` | 是 | 单条详情 |
| POST | `/api/v1/records/{id}/correct/` | 是 | 修正误分类别（本人或管理员，见下） |

### 识别上传

`POST /api/v1/recognize/`  
`Content-Type: multipart/form-data`

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| image | file | 是 | jpg/png/webp，≤5MB |
| source | string | 否 | `upload`（默认）或 `camera` |

成功 `data` 示例：

```json
{
  "record_id": 1,
  "major_class": "可回收垃圾",
  "major_class_code": "recyclable",
  "fine_class": "塑料瓶",
  "fine_class_code": "plastic_bottle",
  "confidence": 0.92,
  "top3": [
    { "class": "塑料瓶", "class_id": 1, "code": "plastic_bottle", "confidence": 0.92 }
  ],
  "inference_ms": 120,
  "image_url": "http://127.0.0.1:8000/media/recognitions/xxx.jpg",
  "mock": true
}
```

`mock: true` 表示当前为后端 Mock，接真实模型后会为 `false`。

### 识别历史与详情

`GET /api/v1/records/`、`GET /api/v1/records/{id}/` 返回的每条记录除原预测外，还包含修正相关字段：

| 字段 | 说明 |
|------|------|
| `predicted_category` | 模型原始预测（**永不覆盖**） |
| `major_class` | 原预测对应大类 |
| `corrected_category` | 用户修正后的细分类；未修正时为 `null` |
| `corrected_major_class` | 修正后大类；未修正时为 `null` |
| `effective_category` | **前端展示用**：有修正取修正，否则取预测 |
| `effective_major_class` | **前端展示用**：有修正取修正大类，否则取原大类 |
| `is_corrected` | 是否已修正（`boolean`） |
| `corrected_at` | 修正时间；未修正时为 `null` |
| `corrected_by` | 修正人用户 id；未修正时为 `null` |
| `corrected_by_username` | 修正人用户名 |

**前端展示建议：** 类别名称、大类、投放提示等一律读 `effective_category` / `effective_major_class`；若 `is_corrected === true`，可加「已人工修正」角标，并可选展示原预测 `predicted_category` 供对比。

单条记录 `data` 示例（节选）：

```json
{
  "id": 42,
  "image_url": "http://127.0.0.1:8000/media/recognitions/xxx.jpg",
  "predicted_category": { "id": 1, "name": "塑料瓶", "code": "plastic_bottle", "major_class": { "id": 1, "name": "可回收垃圾", "code": "recyclable" } },
  "major_class": { "id": 1, "name": "可回收垃圾", "code": "recyclable" },
  "corrected_category": { "id": 2, "name": "纸箱", "code": "cardboard", "major_class": { "id": 1, "name": "可回收垃圾", "code": "recyclable" } },
  "corrected_major_class": { "id": 1, "name": "可回收垃圾", "code": "recyclable" },
  "effective_category": { "id": 2, "name": "纸箱", "code": "cardboard", "major_class": { "id": 1, "name": "可回收垃圾", "code": "recyclable" } },
  "effective_major_class": { "id": 1, "name": "可回收垃圾", "code": "recyclable" },
  "is_corrected": true,
  "corrected_at": "2026-06-19 14:30:00",
  "corrected_by": 3,
  "corrected_by_username": "user01",
  "confidence": 0.92,
  "created_at": "2026-06-19 14:28:00"
}
```

### 修正误分类别

`POST /api/v1/records/{id}/correct/`（需登录）

**权限：**

| 角色 | 可修正范围 |
|------|------------|
| 普通用户 | 仅**本人**的识别记录（`record.user` 与当前用户一致） |
| 管理员 | 任意记录（含匿名识别 `user=null` 的记录） |

**请求体：**

```json
{ "category_id": 2 }
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| category_id | int | 是 | 修正后的细分类 id，须为 `is_active=true` 的类别 |

**成功响应：** HTTP 200，`message` 为 `"分类已修正，并已加入样本"`，`data` 为更新后的完整识别记录（结构同「识别历史与详情」）。

**错误响应：**

| HTTP | code | message 示例 | 说明 |
|------|------|--------------|------|
| 404 | 404 | 识别记录不存在 | `id` 无效 |
| 403 | 403 | 无权修正该识别记录 | 非本人记录且非管理员 |
| 400 | 400 | 无效的 category_id 或该类别已停用 | 类别不存在或已停用 |

**行为说明：**

- 不覆盖 `predicted_category`，仅写入 `corrected_*` 字段；可对同一条记录**重复修正**（后一次覆盖前一次修正结果）。
- 修正成功后，后端会**自动**将图片回流至内部样本库（见下「用户修正 → 样本回流」），前端**无需**也**没有**额外样本接口可调用。

#### 用户修正 → 样本回流（后端隐藏逻辑）

用户在前端点击「修正」后，除更新识别记录外，后端还会静默维护 `Sample` 表，供算法侧后续再训练使用。**该过程对前端透明**，仅需知晓成功 `message` 文案即可。

| 规则 | 说明 |
|------|------|
| 触发时机 | `POST .../correct/` 成功时 |
| 匹配方式 | 按识别记录的 `image_path` 查找未删除样本 |
| 已存在样本 | 更新 `category` 为修正类别；`split` 设为 `train`；若原 `source` 为空则设为 `recognition_correction`，否则保留原 `source` |
| 不存在样本 | 新建样本：`file_path` = 识别图路径，`category` = 修正类别，`split` = `train`，`source` = `recognition_correction` |
| 前端职责 | 无；不要向用户暴露「已加入训练集」等技术细节，可用「分类已更新」等等价文案 |

---

## 5. 管理端接口（管理后台页面用）

需 **管理员** JWT：`UserProfile.role=admin` 或 Django `is_staff`。

| 方法 | 路径 | 说明 |
|------|------|------|
| CRUD | `/api/v1/admin/major-classes/` | 四大类 |
| CRUD | `/api/v1/admin/categories/` | 细分类（删除为软删） |
| GET | `/api/v1/admin/models/` | 模型列表（只读，不支持注册） |
| GET | `/api/v1/admin/models/{id}/` | 模型详情 |
| POST | `/api/v1/admin/models/{id}/activate/` | 切换启用模型 |
| GET/POST | `/api/v1/admin/models/{id}/evaluation/` | 查看/提交评估 |
| GET | `/api/v1/stats/correction-summary/` | 误分类修正统计（管理端），`?start=&end=` |
| GET | `/api/v1/admin/samples/` | 样本列表（分页），`?category_id=&split=` |
| GET | `/api/v1/admin/samples/{id}/` | 样本详情 |
| GET | `/api/v1/admin/samples/image/` | 读取 `dataset/` 样本图片，`?path=` |
| GET | `/api/v1/admin/samples/stats/` | 样本库统计 |
| POST | `/api/v1/admin/samples/import/` | 批量导入样本元数据 |
| POST | `/api/v1/admin/samples/bulk-delete/` | 批量逻辑删除样本 |

> 模型记录由后端 `register_inference_models` 等管理命令预注册，前端**无需**提供「注册模型」表单。

用户端修正接口见 §4「修正误分类别」；管理端统计见下。

### 样本批量删除

`POST /api/v1/admin/samples/bulk-delete/`（需管理员 JWT）

```json
{ "ids": [8021, 8020, 8019] }
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| ids | int[] | 是 | 要删除的样本 id 列表，非空 |

成功 `data`：

```json
{ "deleted": 3, "ids": [8021, 8020, 8019] }
```

- 与单条 `DELETE /admin/samples/{id}/` 相同，均为**逻辑删除**（`is_deleted=true`），**不删除**磁盘图片。
- 已删除或无效 id 会被跳过；若无可删样本，返回 `deleted: 0`。

### 样本库与图片访问

样本图片实体存放在项目目录，与 `file_path` 对应关系：

| `file_path` 前缀 | 磁盘位置 | 说明 |
|------------------|----------|------|
| `dataset/processed/...` | `media/dataset/processed/...` | 算法数据集导入 |
| `recognitions/...` | `media/recognitions/...` | 用户识别 / **修正回流**样本 |

`GET /api/v1/admin/samples/` 每条记录除 `file_path` 外，返回 **`image_url`**：文件存在时为可访问地址，不存在时为 `null`。

**重要：** 无论 `dataset/` 还是 `recognitions/`（含修正回流），`image_url` **统一**指向下方图片接口，前端用同一套带 JWT 的方式加载缩略图（勿对 `recognitions/` 单独拼 `/media/`）。

数据集样本示例：

```json
{
  "id": 8017,
  "file_path": "dataset/processed/test/骨头/sample_029.jpg",
  "image_url": "http://127.0.0.1:8000/api/v1/admin/samples/image/?path=dataset%2Fprocessed%2Ftest%2F%E9%AA%A8%E5%A4%B4%2Fsample_029.jpg",
  "split": "test",
  "source": "algorithm_dataset",
  "category": { "id": 53, "name": "骨头", "code": "bone" }
}
```

修正回流样本示例：

```json
{
  "id": 8021,
  "file_path": "recognitions/3044e08dde9c4d548562b22ef00b17f4.jpg",
  "image_url": "http://127.0.0.1:8000/api/v1/admin/samples/image/?path=recognitions%2F3044e08dde9c4d548562b22ef00b17f4.jpg",
  "split": "train",
  "source": "recognition_correction",
  "category": { "id": 1, "name": "报纸", "code": "newspaper" }
}
```

图片读取（需管理员 JWT）：

```
GET /api/v1/admin/samples/image/?path=recognitions/3044e08dde9c4d548562b22ef00b17f4.jpg
Authorization: Bearer <admin_token>
```

返回图片二进制流（`image/jpeg` 等）。`<img src>` 无法自动带 JWT，请用 axios 请求 `image_url` 转 blob URL，或由页面统一封装图片加载组件。

### 误分类修正统计

`GET /api/v1/stats/correction-summary/`（需管理员 JWT）

**查询参数：**

| 参数 | 说明 |
|------|------|
| start | 可选，起始日期 `YYYY-MM-DD`，按识别记录 `created_at` 过滤 |
| end | 可选，结束日期 `YYYY-MM-DD` |

示例：`GET /api/v1/stats/correction-summary/?start=2026-05-01&end=2026-05-31`

成功 `data` 示例：

```json
{
  "total_recognitions": 120,
  "corrected_count": 8,
  "misclassified_count": 8,
  "correction_rate": 0.0667,
  "top_mispredicted_categories": [
    {
      "category_id": 1,
      "name": "塑料瓶",
      "code": "plastic_bottle",
      "major_class": "可回收垃圾",
      "count": 3
    }
  ],
  "top_corrected_to_categories": [
    {
      "category_id": 2,
      "name": "纸箱",
      "code": "cardboard",
      "major_class": "可回收垃圾",
      "count": 4
    }
  ],
  "correction_pairs": [
    {
      "from_name": "塑料瓶",
      "from_code": "plastic_bottle",
      "to_name": "纸箱",
      "to_code": "cardboard",
      "count": 3
    }
  ]
}
```

| 字段 | 说明 |
|------|------|
| total_recognitions | 时间范围内识别总次数 |
| corrected_count | 被用户/管理员修正过的记录数 |
| misclassified_count | 修正后类别与原始预测不一致的次数 |
| correction_rate | `corrected_count / total_recognitions` |
| top_mispredicted_categories | 被修正最多的**原预测**类别 Top 10 |
| top_corrected_to_categories | 修正**目标**类别 Top 10 |
| correction_pairs | 原预测 → 修正类别 组合 Top 15，适合混淆分析图表 |

---

## 6. 跨域 CORS

后端已允许（可在 `.env` 修改）：

- `http://localhost:5173`
- `http://127.0.0.1:5173`

若前端端口不同，请把地址发给后端加入 `CORS_ALLOWED_ORIGINS`。

---

## 7. 前端建议实现顺序

1. 登录 / 注册，本地存储 `access`（和 `refresh`）
2. 类别列表 + 搜索页
3. 上传识别页（`FormData`）
4. 历史记录列表（带 token）；展示用 `effective_category`，支持 `is_corrected` 角标
5. 识别结果页 / 历史详情：「分类不对？」→ 选类别 → `POST /records/{id}/correct/`
6. 管理端（若有）接 admin 接口与 `correction-summary` 统计卡片

### axios 示例

```javascript
const api = axios.create({ baseURL: 'http://127.0.0.1:8000/api/v1' })
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})
```

---

## 8. 需向后端反馈的事项

- [ ] 前端实际开发服务器地址（用于 CORS）
- [ ] 识别/历史是否强制登录（当前：**历史必须登录**，识别可不登录）
- [ ] UI 是否需要英文错误文案

---

## 9. 联系人

后端负责人：________  
推理服务负责人（成员3）：________
