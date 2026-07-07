# CV / 推理服务对接文档（成员3）

## 1. 职责边界

| 模块 | 负责人 | 说明 |
|------|--------|------|
| 模型训练、权重文件 | 成员3 | 产出 `.pt` / `.onnx` 等 |
| 推理 HTTP 服务 | 成员3 | 独立进程，默认端口 **8001** |
| Django 后端 | 成员2 | 收图 → 调推理 → 落库 → 返回 JSON |
| 前端 | 成员1 | 只调 Django，不直连推理服务 |

---

## 2. 推理服务约定

### 地址（可协商）

```
POST http://127.0.0.1:8001/predict
```

后端 `.env` 配置项：

```env
INFERENCE_SERVICE_URL=http://127.0.0.1:8001/predict
INFERENCE_STUB_SERVICE_URL=http://127.0.0.1:8002/predict
INFERENCE_TIMEOUT_SECONDS=30
INFERENCE_USE_MOCK=false   # false 时按当前启用模型调用 Docker
```

### 请求

`Content-Type: multipart/form-data`

| 字段 | 类型 | 说明 |
|------|------|------|
| image | 二进制文件 | 与 Django 收到的一致 |

（若你们更习惯传服务器路径，需与后端另议，当前实现为 **传文件流**。）

### 响应 JSON（必须字段）

```json
{
  "fine_class_id": 1,
  "confidence": 0.93,
  "top3": [
    { "class": "塑料瓶", "confidence": 0.93 },
    { "class": "纸箱", "confidence": 0.04 },
    { "class": "果皮", "confidence": 0.02 }
  ],
  "inference_ms": 85
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| fine_class_id | int | **必须与 MySQL 细分类表 id 一致** |
| confidence | float | 0~1 |
| top3 | array | 至少 1 项；`class` 为显示名 |
| inference_ms | int | 可选，推理耗时 |

可选兼容字段（后端会尝试解析）：

- `fine_class`：细分类 `code` 或 `name`（若未给 id）

**大类不必返回**：后端根据 `fine_class_id` 查表得到四大类。

---

## 3. 类别 ID 对齐（重要）

Django 入库使用表 `garbage_category`，每条有：

- `id`（推理应返回此 id）
- `code`（如 `plastic_bottle`，建议与训练 label 一致）
- `major_class_id`（四大类外键）

### 初始化种子数据

后端执行：

```bash
python manage.py load_garbage_seed
```

会创建四大类 + 6 条示例细分类。请成员3：

1. 在训练前拿到 **code ↔ label** 对照表（可导出 CSV 或文档）
2. 新增类别时通知后端在库中增加记录，**不要硬编码假设 id 不变**

### 导出当前类别表（给成员3）

```bash
python manage.py shell
```

```python
from garbage.models import GarbageCategory
for c in GarbageCategory.objects.select_related("major_class"):
    print(c.id, c.code, c.name, c.major_class.code)
```

---

## 4. Mock 模式

`INFERENCE_USE_MOCK=true` 时 Django **不调用** 8001，随机返回库中已有类别，便于前端先联调。

成员3 服务就绪后：

1. 启动推理服务（8001）
2. 后端 `.env` 设 `INFERENCE_USE_MOCK=false`
3. 重启 `runserver`

---

## 5. CV 模型切换（真实 + Stub）

管理端 `POST /api/v1/admin/models/{id}/activate/` 切换启用模型后，Django 识别时会读取该模型 `config_json.inference_url`，路由到不同 Docker 服务。

| 模型名 | 端口 | 行为 |
|--------|------|------|
| `hierarchical-mobilenet-v1` | 8001 | 真实分层推理 |
| `stub-fixed-cardboard-v1` | 8002 | 任意图片固定返回「纸箱」 |

### 初始化

```bash
docker compose up -d --build
python manage.py register_inference_models
```

`.env` 需 `INFERENCE_USE_MOCK=false`。

### 验收

1. 启用真实模型 → 上传不同图片 → 结果随图片变化，`inference_backend: hierarchical`
2. 启用 Stub 模型 → 任意图片 → 始终「纸箱」、`inference_backend: stub`

识别响应新增字段（便于前端调试）：`inference_backend`、`model_name`、`model_id`。

---

## 6. 模型版本登记

模型记录**不在管理端 API 注册**，由后端管理命令或 Django Admin 维护：

```bash
python manage.py register_inference_models          # Stub 测试模型
python manage.py register_inference_models --with-real --activate real  # 含真实模型
python manage.py import_model_metrics --file <评估.json>
```

管理端 API 仅支持：**列表、详情、切换启用、查看/提交评估**。

识别记录会关联当前启用模型 id。

---

## 7. 推荐推理服务最小示例（Flask）

```python
from flask import Flask, request, jsonify

app = Flask(__name__)

@app.post("/predict")
def predict():
    file = request.files["image"]
    # TODO: 预处理 + 模型推理
    return jsonify({
        "fine_class_id": 1,
        "confidence": 0.95,
        "top3": [
            {"class": "塑料瓶", "confidence": 0.95},
            {"class": "纸箱", "confidence": 0.03},
            {"class": "果皮", "confidence": 0.02},
        ],
        "inference_ms": 50,
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8001)
```

---

## 8. 联调检查清单

- [ ] 8001 真实服务、8002 Stub 服务均可 POST 图片并返回 JSON
- [ ] `fine_class_id` / `fine_class` code 与数据库一致
- [ ] 后端 `INFERENCE_USE_MOCK=false` 后识别结果 `mock: false`
- [ ] 切换 Stub 模型后任意图片均返回纸箱
- [ ] 超时默认 30s，慢模型需协商调大 `INFERENCE_TIMEOUT_SECONDS`

---

## 9. 联系人

Django 后端：________  
前端：________
