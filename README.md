# TrashClassificationSystem

智能垃圾分类系统 — 前后端 + 小程序 monorepo。

| 目录 | 说明 |
|------|------|
| `TrashClassificationBackend` | Django API + 推理服务 |
| `TrashClassificationFront` | React + Vite 管理端/用户端 |
| `TrashClassificationMiniProgram` | 支付宝小程序 |

## 本地运行

详见各子目录 README 及 `.env.example` 配置说明。

### 后端

```bash
cd TrashClassificationBackend
cp .env.example .env   # Windows: copy .env.example .env
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

### 前端

```bash
cd TrashClassificationFront
cp .env.example .env.development   # Windows: copy .env.example .env.development
npm install
npm run dev
```

### 小程序

使用支付宝开发者工具打开 `TrashClassificationMiniProgram/TrashMiniProgram` 目录，并在 `utils/config.js` 中配置后端地址。
