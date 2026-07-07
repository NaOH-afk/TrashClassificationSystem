# 组内交付清单（后端 → 前端 / CV）

## 给前端成员（成员1）

请转发或共享：`docs/API-for-frontend.md`

**最少需提供：**

1. Base URL：`http://127.0.0.1:8000/api/v1/`
2. Swagger：http://127.0.0.1:8000/api/docs/
3. 统一响应 `{ code, message, data }`
4. JWT：登录后 Header `Authorization: Bearer <access>`
5. 识别接口：`POST /recognize/`，`multipart`，字段 `image`、`source`
6. CORS 已开；若端口不是 5173，把地址发给后端

**测试账号（自行注册或后端创建）：**

```bash
python manage.py load_garbage_seed
# 注册普通用户：POST /api/v1/auth/register/
# 管理员：Django Admin 将用户 is_staff 勾选，或 shell 中 profile.role='admin'
```

---

## 给 CV 成员（成员3）

请转发或共享：`docs/integration-for-cv.md`

**最少需提供：**

1. 推理 URL 约定：`POST http://127.0.0.1:8001/predict`
2. 请求/响应 JSON 字段说明（见文档）
3. `fine_class_id` 必须与 MySQL `garbage_category.id` 对齐
4. 类别对照表（执行 `load_garbage_seed` 后的 id/code/name）
5. Mock 开关：开发阶段 `INFERENCE_USE_MOCK=true`；接好后端改 `false`

**建议成员3 交付物：**

- [ ] 推理服务可运行脚本 + README
- [ ] `requirements-ml.txt`（独立环境，勿与 Django 混装）
- [ ] label 与 `garbage_category.code` 映射表
- [ ] 示例请求 curl

---

## 后端本地一键准备

```bash
conda activate <env>
pip install -r requirements.txt
python manage.py migrate
python manage.py load_garbage_seed
python manage.py runserver
```
