# OmniShare · 全能文件分享站

> 开箱即用的**自托管文件分享站**：上传 → 分享 → 预览 → 下载。多用户与配额、分块断点续传、后台上传、多条分享链接（文件 / 文件夹，密码 / 到期 / 次数 / 停用）、15+ 格式在线预览、文件夹、回收站、收藏、API 令牌与开放 v1 API、管理后台与审计统计。

- 文件存本地磁盘或 S3 兼容对象存储；元数据库用 SQLite 或 PostgreSQL
- Node.js 22+（兼容 Bun）· Express · 原生 JS，无构建步骤、无外部 CDN，数据全在自己服务器上

---

## 功能特性

**上传**
- 拖拽或点击上传，多文件队列，实时显示进度 / 速度 / 剩余时间
- 分块上传 + 断点续传：支持暂停 / 继续 / 取消 / 重试；关闭或刷新页面后重选原文件即可续传
- 后台上传（Chrome / Edge / Opera / 三星浏览器，Android 74+）：切应用、锁屏、关页面都继续传，通知栏显示进度；其他浏览器退回页面内上传，上传时保持屏幕常亮，回页面自动续传
- 单文件默认上限 2 GB（后台可调 1 MB–100 GB）；上传大小与配额校验
- 下载支持断点续传、中文文件名；批量打包 ZIP 下载或逐个下载，交给浏览器下载管理器（切后台 / 锁屏继续）

**文件管理**
- 网格 / 列表视图，按类型筛选，按时间 / 名称 / 大小 / 下载次数排序
- 文件夹：新建 / 重命名 / 移动 / 删除，多层嵌套、面包屑导航
- 移动 / 复制到任意文件夹（可当场新建），副本自动命名去重
- 点击文件卡片 / 行任意位置直接预览
- 跨文件夹搜索文件名、分页、收藏（星标）
- 回收站：软删除、可恢复、超期自动清理、可一键清空
- 重命名；卡片展示大小、类型、上传时间、下载次数与分享条数

**分享链接**
- 一键复制分享链接（`/f/<token>`）与直链（`?dl=1` 打开即下载），重复点击复用有效链接
- 一个文件多条链接，每条可独立设：访问密码（随机生成 / 可查看）、有效期、最多下载次数、备注、停用 / 启用、删除
- 文件夹分享：分享整个文件夹，分享页实时同步文件夹内容（增删 / 移入移出 / 改名都会更新），可浏览子文件夹、逐个下载或多选下载（选文件 / 文件夹，多个项目自动打包 ZIP）
- 分享状态：有效 / 已过期 / 已停用 / 次数用完；分享二维码
- 「分享链接」视图集中管理全部分享与访问 / 下载次数

**在线预览（15+ 格式，浏览器本地完成）**

| 类型 | 说明 |
| --- | --- |
| 图片 / HEIC / TIFF | 图片直接查看，HEIC / TIFF 浏览器不支持时自动解码 |
| 视频 / 音频 | HTML5 播放器，支持拖动进度 |
| PDF / Word / Excel / CSV / PPT | 文档预览（Excel 多工作表、PPT 最多 80 页） |
| Markdown / JSON / 代码 / 文本 | 渲染、树形高亮、语法高亮（文本上限 3 MB） |
| ZIP / EPUB | 列出 ZIP 目录并预览包内文件；EPUB 阅读器 |

**多用户与后台**
- 首次访问初始化管理员；支持开放注册 + 邀请码
- 每用户独立空间与存储配额；登录 / 注册 / 分享密码尝试限流；改密码后其他设备会话失效
- 管理后台：用户管理、站点设置（站点名、注册、邀请码、单文件上限、默认配额、回收站天数、分块大小）、数据概览（存储、下载、分享、排行等）、审计日志

**开发者**
- 设置页生成 `os_` 开头的 API 令牌（只显示一次），`Authorization: Bearer` 调用 `/api/v1/*`，权限与账号一致

**体验**
- 深色 / 浅色 / 跟随系统主题，手机端抽屉侧栏 + 双列卡片，预览支持返回手势关闭弹窗

---

## 界面截图

| | |
| --- | --- |
| ![文件列表](screenshots/02-files.png) 文件视图 | ![列表视图](screenshots/03-files-list.png) 列表视图 |
| ![图片预览](screenshots/04-preview-image.png) 图片预览 | ![Markdown 预览](screenshots/05-preview-markdown.png) Markdown 预览 |
| ![分享弹窗](screenshots/07-share-modal.png) 分享管理 | ![分享链接](screenshots/08-shares.png) 分享链接视图 |
| ![分享落地页](screenshots/16-share-page.png) 公开分享页 | ![管理后台](screenshots/13-admin-overview.png) 管理后台 |
| ![文件夹](screenshots/21-folders.png) 文件夹 | ![移动端](screenshots/19-mobile-files.png) 移动端 |

> 更多截图见 [`screenshots/`](screenshots/)。

---

## 快速开始

**环境要求**：Node.js ≥ 22.5（或 Bun）

```bash
npm install
cp .env.example .env   # 可选：配置环境变量
npm start              # 打开 http://localhost:3000 初始化管理员
```

```bash
npm run dev    # 开发模式（改代码自动重启）
npm run seed   # 生成演示数据：demo / demo1234，管理员 admin / admin123
```

---

## Docker 部署

```bash
docker compose up -d --build        # 数据持久化在 ./data
```

```bash
docker build -t omnishare:latest .
docker run -d --name omnishare --restart unless-stopped \
  -p 3000:3000 -v "$(pwd)/data:/data" omnishare:latest
```

- 反向代理后部署：设 `TRUST_PROXY=1`，HTTPS 再设 `COOKIE_SECURE=1`；Nginx 需关闭上传缓冲（`proxy_request_buffering off; client_max_body_size 0;`）

---

## Prisma Compute 部署（可选）

1. 把仓库推送到 GitHub，打开 <https://console.prisma.io> → **New Project** → 选择仓库（默认 `npm ci` + `npm start`）。
2. 平台自动注入数据库与 Object Store 变量，OmniShare 自动识别并采用（元数据存 Prisma Postgres、文件存 Object Store），无需手动填变量；手动设置的 `DATABASE_URL` / `S3_*` 等优先。
3. 点 **Deploy**，打开分配的 `*.prisma.build` 域名创建管理员即可。重新部署不丢数据。

---

## 环境变量

可在 `.env` 或 `docker compose` 的 `environment` 中配置（系统环境变量优先）。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `./data` | 数据目录：数据库、密钥、`files/` 文件本体、`tmp/` 上传分块 |
| `DATABASE_URL` | 不设置 | PostgreSQL 连接串（如 Prisma Postgres），设置后元数据存 PostgreSQL 并自动建表；不设置用 SQLite |
| `MAX_UPLOAD_MB` | `2048` | 单文件上限（MB），仅首次启动写入，之后可在后台改 |
| `DEFAULT_QUOTA_MB` | `10240` | 新用户默认配额（MB），`0` = 不限制 |
| `CHUNK_SIZE_MB` | `4` | 分块大小（MB），影响之后新开始的上传 |
| `TRUST_PROXY` | `0` | `1` = 信任反向代理头 |
| `COOKIE_SECURE` | `0` | `1` = Cookie 仅走 HTTPS |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | 不设置 | 四项都设置后启用 S3 兼容对象存储（Prisma Object Store / MinIO / R2 / AWS S3） |
| `S3_REGION` | `auto` | 签名区域；AWS S3 填所在区域（如 `us-east-1`） |
| `S3_FORCE_PATH_STYLE` | `0` | `0` = 虚拟主机风格；`1` = 路径风格（MinIO 等） |
| `S3_PREFIX` | 空 | 对象键前缀（如 `omnishare`） |

管理后台 → 站点设置（立即生效）：站点名称、开放注册、邀请码、单文件上限、默认配额、回收站保留天数、上传分块大小。

---

## 使用说明

**上传续传**：拖拽或点「上传文件」→ 大文件自动分块上传，可暂停 / 继续 / 取消 / 重试。传输中关闭或刷新页面后，重新打开会看到待续传任务（已完成 x/y 块），点「选择文件继续」选同一个原文件即可只补传剩余分块；也可直接用上传按钮重选同一文件自动接续。未完成的上传 24 小时无活动自动清理。

**文件夹 / 移动复制**：工具栏「＋ 新建文件夹」在当前目录创建；点文件夹进入，面包屑可跳回上级。勾选文件后可「移动到… / 复制到…」，弹窗逐级浏览或当场新建文件夹；副本命名 `原名 (副本).后缀`，重复复制自动编号。文件夹不可移入自身或子文件夹；删除文件夹时其中文件进回收站。文件夹卡片 / 行上的「分享」可创建文件夹分享链接，链接始终展示该文件夹的最新内容。

**预览**：点击卡片 / 行任意位置打开预览；图片 / 视频 / 音频 / PDF 可拖进度条，JSON 可切树形 / 源码，ZIP 可预览包内文件。

**分享**：卡片「分享」按钮快速生成永久链接（再次点击复用）；「分享」弹窗可建多条链接，分别设密码、有效期（1 / 7 / 30 天或自定义）、下载上限、备注，可停用 / 启用 / 删除 / 查看密码 / 二维码。分享页 `/f/<token>`，加 `?dl=1` 直接下载（文件夹分享为整夹打包 ZIP）；文件夹分享页可勾选多个文件 / 子文件夹后点「下载所选」（单个文件直接下载，多个自动打包 ZIP）。

**回收站**：删除先进回收站，可恢复、彻底删除或清空；超过保留天数自动清理。

**API 令牌**：「设置 → API 令牌」生成 `os_` 令牌（只显示一次）。

```bash
# 上传并生成永久分享链接
curl -T ./report.zip -H "Authorization: Bearer os_xxx" \
  "http://localhost:3000/api/v1/upload?name=report.zip&share=1"

# 列出文件
curl -H "Authorization: Bearer os_xxx" "http://localhost:3000/api/v1/files?q=report"
```

---

## 开放 API（v1）

认证：`Authorization: Bearer <令牌>`；除上传为原始二进制请求体外均为 JSON。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/me` | 当前用户、站点与限制 |
| GET | `/api/v1/files?q=&limit=` | 我的文件列表（limit 1–100，默认 50） |
| POST | `/api/v1/upload?name=<文件名>&share=1` | 上传单个文件（需带 `Content-Length`），`share=1` 同时生成永久分享链接 |
| POST | `/api/v1/files/:id/share` | 为已有文件创建永久分享链接 |
| DELETE | `/api/v1/files/:id` | 移入回收站 |
| GET | `/api/v1/files/:id/raw` | 预览 / 内联读取（支持 Range） |
| GET | `/api/v1/files/:id/download` | 下载（计数） |

错误返回 `{ "error": "说明" }` 与对应状态码（400 / 401 / 403 / 404 / 410 / 413 / 429）。

---

## 安全与备份

- 密码加盐哈希；会话 Cookie 仅服务端可读；登录 / 注册 / 分享密码限流；跨站请求校验；文件按属主隔离
- HTML / SVG 等可能执行脚本的内容以沙箱方式返回；预览库本机加载，不依赖外部 CDN
- 备份：停止服务后备份整个 `DATA_DIR`（或热备数据库 + `secret.key` + `files/`）；`secret.key` 丢失后已有分享密码原文无法查看（不影响校验与下载）

---

## License

[MIT](LICENSE) © 2026 OmniShare
