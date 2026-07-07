# 推理服务（Docker）

分层模型 `inference_hierarchical.py`，对接 Django `POST /api/v1/recognize/`。

## 本地运行（不 Docker）

```bash
cd inference_service
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8001
```

## Docker

### 单独构建

```bash
cd inference_service
docker build -t trash-inference .
docker run -p 8001:8001 --name trash-inference trash-inference
```

### 与 Stub 服务一起启动（推荐）

项目根目录：

```bash
docker compose up -d --build
```

- 真实分层模型：`http://127.0.0.1:8001/predict`
- Stub 固定纸箱：`http://127.0.0.1:8002/predict`（见 `inference_stub/`）

注册模型并写入路由 URL：

```bash
python manage.py register_inference_models
```

## 自测

```bash
curl http://127.0.0.1:8001/health
curl -X POST http://127.0.0.1:8001/predict -F "image=@test.jpg"
```

## Django `.env`

```env
INFERENCE_USE_MOCK=false
INFERENCE_SERVICE_URL=http://127.0.0.1:8001/predict
INFERENCE_STUB_SERVICE_URL=http://127.0.0.1:8002/predict
INFERENCE_TIMEOUT_SECONDS=60
```

## 类别映射

`category_map.json` 将算法输出的中文细分类映射为 `garbage_category.id`。  
若数据库 id 与种子数据不一致，请修改该文件。

未在映射表中的类别会返回 `fine_class` 中文名，由 Django 按名称查库；仍找不到则识别失败。
