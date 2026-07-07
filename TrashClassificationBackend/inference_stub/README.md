# Stub 推理服务（固定返回纸箱）

用于验证 **CV 模型切换**：管理端切换到本模型后，任意图片识别结果均为「纸箱」。

- 无 PyTorch，镜像体积小
- 默认端口 **8002**

## 本地运行

```bash
cd inference_stub
pip install -r requirements.txt
uvicorn app:app --host 0.0.0.0 --port 8002
```

## Docker

```bash
cd inference_stub
docker build -t trash-inference-stub .
docker run -p 8002:8002 --name trash-inference-stub trash-inference-stub
```

## 自测

```bash
curl http://127.0.0.1:8002/health
curl -X POST http://127.0.0.1:8002/predict -F "image=@test.jpg"
```

## 环境变量

| 变量 | 默认 | 说明 |
|------|------|------|
| `STUB_FINE_CLASS_CODE` | `cardboard` | 返回的细分类 code，需与数据库一致 |
| `STUB_FINE_CLASS_NAME` | `纸箱` | 返回的显示名 |
| `STUB_CONFIDENCE` | `0.99` | 固定置信度 |

## Django 注册

```bash
python manage.py register_inference_models
```

会在 `model_version` 表中创建/更新 `stub-fixed-cardboard-v1`，并在 `config_json.inference_url` 指向本服务。
