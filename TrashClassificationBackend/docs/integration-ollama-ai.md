# Ollama AI 分析接口（管理端）

本地需已安装并运行 Ollama，且已拉取 `deepseek-r1`（或 `.env` 中配置的模型）。

```bash
ollama serve
ollama list
```

## 配置（`.env`）

```env
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=deepseek-r1
OLLAMA_EMBED_MODEL=nomic-embed-text
OLLAMA_TIMEOUT_SECONDS=180
```

## 接口一览

均需 **管理员 JWT**。

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/admin/ai/status/` | 检查 Ollama 是否可达、模型是否在列表中 |
| GET | `/api/v1/admin/ai/analysis-models/` | 可选分析模型列表与当前选中（deepseek / qwen） |
| POST | `/api/v1/admin/ai/analysis-models/switch/` | 切换当前分析模型 |
| POST | `/api/v1/stats/ai-insights/` | 仪表盘数据：可靠性、数据量、解释性、规律与关联 |
| POST | `/api/v1/admin/ai/model-insights/` | 单模型适用场景；或两模型对比 |

### 切换分析模型（deepseek ↔ qwen）

`GET /api/v1/admin/ai/analysis-models/`

`POST /api/v1/admin/ai/analysis-models/switch/`

```json
{ "model_id": "qwen" }
```

`model_id` 可选：`deepseek` | `qwen`（见 `.env` 中 `OLLAMA_MODEL_DEEPSEEK` / `OLLAMA_MODEL_QWEN`）。

切换后，后续 `ai-insights` / `model-insights` 均使用新模型；配置写入数据库，重启 Django 仍生效。

首次使用前请：`ollama pull qwen2.5:3b`

### 1. 仪表盘 AI 解读

`POST /api/v1/stats/ai-insights/`

Body（可选）：

```json
{ "start": "2026-05-01", "end": "2026-05-31" }
```

后端自动汇总：类别分布、识别趋势、Top 类别、当前模型准确率、样本库规模等，再调用 Ollama 输出结构化 JSON。

### 2. 模型分析 / 对比

`POST /api/v1/admin/ai/model-insights/`

单模型：

```json
{ "model_id": 1 }
```

两模型对比：

```json
{ "model_id": 1, "compare_model_id": 2, "start": "2026-05-01", "end": "2026-05-31" }
```

**主要依据**各模型 `recognition_history`（历史识别记录：使用量、修正率、平均置信度、Top 类别、修正对等）；**次要依据**离线 `model_evaluation`（混淆矩阵、report_json）。`start`/`end` 可选，过滤识别时间范围。

## 响应示例

```json
{
  "code": 0,
  "message": "分析完成",
  "data": {
    "analysis": { "...": "结构化结论，字段见 prompt 约定" },
    "model_used": "deepseek-r1",
    "context_snapshot": { "...": "送入 LLM 的原始统计快照" }
  }
}
```

失败时 `code=503`，`message` 为 Ollama 连接/超时错误。

### 常见 404：`POST /api/chat`

1. **模型未安装或名称不一致**（最常见）  
   - 执行 `ollama list`，看实际名称（如 `deepseek-r1:7b`）  
   - `.env` 中 `OLLAMA_MODEL` 可写短名 `deepseek-r1`，后端会自动匹配  
   - 若没有：`ollama pull deepseek-r1`

2. **浏览器访问 `/api/chat` 显示 405**  
   - 正常：该地址只接受 **POST**，不能用浏览器 GET 打开。

3. **仍失败时**  
   - 后端会自动回退到 `POST /api/generate`  
   - 先调 `GET /api/v1/admin/ai/status/`，看 `model_available` 与 `hint`

## 前端建议

- 管理看板增加「AI 解读」按钮，调用 `stats/ai-insights/`，展示 `analysis.conclusions`、`reliability` 等卡片。
- 模型管理页增加「AI 分析」「对比模型」调用 `admin/ai/model-insights/`。
- 首次联调先调 `admin/ai/status/` 确认 Ollama 正常；deepseek-r1 较慢，需 loading（最长约 180s）。

## 词向量模型

`OLLAMA_EMBED_MODEL` 已在配置中预留；当前分析流程使用 Chat API，未调用 embed。后续若做 RAG 可扩展 `OllamaClient.embed()`。
