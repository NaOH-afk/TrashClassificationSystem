# 依赖说明（中文）

本仓库 `requirements.txt` 仅包含**后端 Django 服务**所需包。

数据库使用 **MySQL**，连接信息写在 `.env`（见 `.env.example`）。首次切换后执行：

```bash
pip install -r requirements.txt
python manage.py migrate
```

- **成员1（前端）**：使用 Node.js，单独维护前端依赖。
- **成员3（CV）**：建议在独立虚拟环境中维护 `requirements-ml.txt`（如 torch、opencv、ultralytics 等）。

合并全组依赖时，可新增 `requirements-full.txt`，避免版本冲突。
