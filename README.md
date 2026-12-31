# OmniShare · 全能文件分享站

> 上传文件 → 生成分享链接 → 在线预览 → 下载。OmniShare 是一个开箱即用的**自托管文件分享站**：多用户与配额、分块断点续传、可管理的多条分享链接（密码 / 到期 / 下载上限 / 停用）、浏览器端 15+ 格式在线预览、文件夹整理、回收站、收藏、API 令牌与开放 v1 API、管理后台、审计日志与统计，一条命令即可自托管。

- 文件本体可存本地磁盘或 S3 兼容对象存储（Prisma Object Store / MinIO / R2 / AWS S3），元数据库可选 SQLite 或 PostgreSQL（Prisma Postgres）
- 不依赖任何外部 CDN，数据 100% 在自己的服务器上

---

## 目录

- [功能特性](#功能特性)
- [界面截图](#界面截图)
- [快速开始](#快速开始)
- [Docker 部署](#docker-部署)
- [Prisma Compute 部署（可选）](#prisma-compute-部署可选)
- [环境变量](#环境变量)
- [使用说明](#使用说明)
- [开放 API（v1）](#开放-apiv1)
- [安全与备份](#安全与备份)
- [License](#license)

---

## 功能特性

**文件与上传**

- 拖拽到页面任意位置上传，或点击「上传文件」；多文件队列、实时进度 / 速度 / 剩余时间
- **分块上传 + 断点续传**：默认 4 MB 分块（使用对象存储时每块至少 5 MB）；支持暂停 / 继续 / 取消 / 重试
- **关闭或刷新页面后续传**：重新打开后上传任务会留在队列里，点击「选择文件继续」并选中同一个原文件即可从已完成的分块继续；也可以直接用上传按钮重新选择同一个文件，会自动接到待续传任务上
- **后台上传**：在支持 Background Fetch 的浏览器（Chrome / Edge / Opera / 三星浏览器，Android 74+）里，切到其他应用、锁屏都继续传，关掉页面也会传完（系统通知栏显示进度）；重新打开页面时上传任务会自动接回队列
- **其他浏览器**：页面内分块上传；上传期间保持屏幕常亮，切到后台被系统中断后，回到页面自动从断点续传
- 单文件默认上限 2 GB（管理后台可调 1 MB–100 GB）；上传大小校验、配额校验
- 下载支持断点续传（HTTP Range）、中文文件名
- **文件存储可选本地磁盘或 S3 兼容对象存储**：设置 `S3_*` 后，上传 / 预览 / 下载 / ZIP 打包 / 删除全部走对象存储，上传大小不受服务器剩余磁盘限制；取消或过期的上传会自动清理
- **元数据库可选 SQLite 或 PostgreSQL**：设置 `DATABASE_URL` 即切换到 PostgreSQL 并自动建表，不设置则使用零依赖的 SQLite 文件

**文件管理**

- 网格 / 列表两种视图；按类型筛选、按上传时间 / 更新时间 / 名称 / 大小 / 下载次数排序
- **文件夹**：新建 / 重命名 / 移动 / 删除，支持多层嵌套；面包屑导航；在哪个文件夹里上传，文件就存进哪个文件夹
- **移动与复制**：单个或勾选多个文件后「移动到… / 复制到…」，可逐级浏览文件夹并当场新建文件夹；副本自动命名「文件名 (副本)」并去重编号；文件夹同样可以移动
- 点击文件卡片 / 列表行的任意位置即可**直接预览**
- 搜索文件名（跨文件夹）、分页；批量**打包成 ZIP 下载**或**逐个下载原文件**——下载交给浏览器下载管理器，切到其他应用、锁屏时也会继续，页面关掉也能下完；支持批量移动、复制、收藏、移入回收站、恢复 / 彻底删除
- 「我的收藏」视图（星标）
- **回收站**：软删除、可恢复；删除文件夹时其中的文件一并进入回收站；超过保留天数（默认 30 天，可调）自动清理；可一键清空
- 重命名；卡片展示文件大小、类型、上传时间、下载次数与分享条数

**分享链接**

- 一键复制分享链接（`/f/<10位token>`）与直链（`?dl=1` 打开即下载），再次点击复用已有的有效链接
- **一个文件可以有多条分享链接**，每条独立配置：访问密码（可随机生成、可查看）、有效期（1 / 7 / 30 天或自定义天数）、最多下载次数、备注、停用 / 启用、删除
- 分享状态：`有效 / 已过期 / 已停用 / 次数用完`，过期、停用、用完都会显示对应的提示页
- 分享二维码（本地生成，不依赖外网）
- 「分享链接」管理视图：集中查看全部分享、访问 / 下载次数、到期时间，可复制、打开、停用、删除

**在线预览（15+ 格式，全部在浏览器本地完成）**

| 类型 | 说明 |
| --- | --- |
| 图片 | JPG / PNG / GIF / WebP / SVG / BMP 等 |
| HEIC / TIFF | 浏览器原生不支持时自动解码 |
| 视频 / 音频 | HTML5 播放器，支持拖动进度条 |
| PDF | 浏览器内置 PDF 阅读器 |
| Word (.docx) | 转 HTML 预览 |
| Excel (.xlsx / .xls) / CSV | 表格预览，多工作表切换 |
| PPT (.pptx) | 文字、图片、表格，最多 80 页 |
| Markdown | 渲染预览 |
| JSON | 语法高亮 + 可折叠树形视图 |
| 代码 / 文本 | 语法高亮（文本预览上限 3 MB） |
| ZIP | 列出压缩包目录，并可预览包内文件 |
| EPUB | 电子书阅读器（目录、翻页） |

**多用户与权限**

- 首次访问引导初始化管理员；支持 **开放注册 + 邀请码**（管理后台开关）
- 每个用户独立空间；管理员可设置每用户存储配额（0 = 不限制）
- 登录失败、注册、分享密码尝试有限流；修改密码后其他设备会话全部失效；管理员可停用 / 删除账号

**管理后台**

- 用户管理：新建 / 编辑 / 重置密码 / 调整角色与配额 / 停用 / 删除（删除会一并清理其文件）
- 站点设置：站点名称、开放注册、邀请码、单文件上限、默认配额、回收站保留天数、上传分块大小（改完立即生效）
- 数据概览：用户数、文件数、存储用量、下载次数、有效分享、磁盘可用空间、用户空间占用、下载排行、最近操作
- 审计日志：登录、注册、上传、删除、分享、管理操作等记录

**开发者与自动化**

- **API 令牌**：在设置页生成 `os_` 开头的令牌（只在创建时显示一次），用 `Authorization: Bearer` 调用 `/api/v1/*`
- 一条 `curl` 命令即可上传并生成分享链接；令牌权限与所属账号一致

**体验**

- 深色 / 浅色 / 跟随系统三套主题，响应式布局（手机端抽屉侧栏 + 双列卡片）
- 手机端预览支持返回手势 / 返回键关闭弹窗
- 中文本地化界面、Toast 提示、「更多」菜单、确认弹窗、拖拽遮罩、空状态引导

---

## 界面截图

| | |
| --- | --- |
| ![文件列表](screenshots/02-files.png) 文件视图：统计卡片、存储分布、上传队列、网格卡片 | ![列表视图](screenshots/03-files-list.png) 列表视图：筛选、排序、批量操作 |
| ![图片预览](screenshots/04-preview-image.png) 在线预览：图片 | ![Markdown 预览](screenshots/05-preview-markdown.png) 在线预览：Markdown |
| ![分享管理弹窗](screenshots/07-share-modal.png) 分享弹窗：多条链接、密码 / 有效期 / 次数 / 停用 | ![分享链接视图](screenshots/08-shares.png) 分享链接集中管理 |
| ![分享密码页](screenshots/15-share-password.png) 公开分享页：密码验证 | ![分享落地页](screenshots/16-share-page.png) 公开分享页：在线预览 + 下载 |
| ![断点续传：暂停](screenshots/17-upload-paused.png) 分块上传暂停 | ![断点续传：刷新后继续](screenshots/18-upload-resume-prompt.png) 刷新页面后选择原文件继续 |
| ![管理后台概览](screenshots/13-admin-overview.png) 管理后台：数据概览 | ![审计日志](screenshots/14-admin-audit.png) 管理后台：审计日志 |
| ![用户管理](screenshots/11-admin-users.png) 管理后台：用户与配额 | ![站点设置](screenshots/12-admin-settings.png) 管理后台：站点设置 |
| ![设置页](screenshots/09-settings.png) 个人设置：资料 / 密码 / 主题 / API 令牌 | ![浅色主题](screenshots/10-light-theme.png) 浅色主题 |
| ![初始化](screenshots/01-setup.png) 首次启动：初始化管理员 | ![移动端](screenshots/19-mobile-files.png) 移动端适配 |
| ![文件夹](screenshots/21-folders.png) 文件夹：网格卡片与「新建文件夹」 | ![文件夹视图](screenshots/22-folder-view.png) 文件夹内：面包屑导航 |
| ![移动 / 复制选择器](screenshots/23-folder-picker.png) 移动 / 复制目标选择器（可当场新建文件夹） | ![移动端侧栏](screenshots/20-mobile-sidebar.png) 移动端侧栏 |

> 其余截图见 [`screenshots/`](screenshots/)。

---

## 快速开始

**环境要求**：Node.js ≥ 22.5（或 Bun 运行时）

```bash
# 1. 安装依赖
npm install

# 2. （可选）配置环境变量
cp .env.example .env

# 3. 启动
npm start
# 打开 http://localhost:3000 → 按引导创建管理员账号
```

想要一份现成的演示数据（1 个管理员 + 演示用户 + 5 个文件 + 4 条不同配置的分享链接）：

```bash
npm run seed     # 之后再 npm start
# 演示用户：demo / demo1234    管理员：admin / admin123
```

常用命令：

```bash
npm start        # 启动服务
npm run dev      # 开发模式（改代码自动重启）
npm run seed     # 生成演示数据（幂等：已存在则跳过）
```

---

## Docker 部署

```bash
# 方式一：docker compose（推荐）
docker compose up -d --build
# 数据持久化在 ./data（容器内 /data）

# 方式二：docker run
docker build -t omnishare:latest .
docker run -d --name omnishare --restart unless-stopped \
  -p 3000:3000 -v "$(pwd)/data:/data" omnishare:latest
```

- 首次启动后打开 `http://服务器IP:3000` 初始化管理员
- 放在 Nginx / Caddy / Cloudflare 后面时：设置 `TRUST_PROXY=1`，HTTPS 访问时再设置 `COOKIE_SECURE=1`

Nginx 反向代理示例：

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_request_buffering off;
    proxy_read_timeout 3600s;
    client_max_body_size 0;
}
```

---

## Prisma Compute 部署（可选）

1. 把仓库推送到 GitHub，打开 <https://console.prisma.io> → **New Project** → 选择这个仓库（默认 `npm ci` + `npm start`，无需改构建命令）。
2. **零配置部署**：平台自动注入 `COMPOSER_<服务名>_*` 资源变量（数据库连接串、Object Store 端点 / 桶 / 密钥、端口、访问地址），OmniShare 自动识别：元数据存 Prisma Postgres、文件本体存 Object Store，连接仓库后直接部署，无需填写变量。
3. 点 **Deploy**，等状态变成 Live，打开分配的 `*.prisma.build` 域名按引导创建管理员即可。

> **手动变量优先**：手动设置 `DATABASE_URL`、`S3_*`、`PORT`、`DATA_DIR`、`TRUST_PROXY`、`COOKIE_SECURE` 时使用手动设置的值。`MAX_UPLOAD_MB`、`DEFAULT_QUOTA_MB`、`CHUNK_SIZE_MB` 无平台默认值，通过环境变量设置。
>
> **持久化**：元数据存 Prisma Postgres、文件本体存 Object Store，重新部署不丢失数据；对象存储模式下上传不占本机磁盘。

---

## 环境变量

可以在 `.env` 中配置（已存在的系统环境变量优先），或直接通过 `docker compose` 的 `environment` 传入。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `./data` | 数据目录：数据库、密钥、`files/` 文件本体、`tmp/` 上传临时分块 |
| `DATABASE_URL` | 不设置 | PostgreSQL 连接串（如 Prisma Postgres）；设置后元数据改存 PostgreSQL 并自动建表，不设置则用 `DATA_DIR` 里的 SQLite |
| `MAX_UPLOAD_MB` | `2048` | 单文件大小上限（MB），仅首次启动时写入默认设置，之后可在管理后台修改 |
| `DEFAULT_QUOTA_MB` | `10240` | 新用户默认配额（MB），`0` 表示不限制；之后可在管理后台修改 |
| `CHUNK_SIZE_MB` | `4` | 分块大小（MB），影响之后新开始的上传任务 |
| `TRUST_PROXY` | `0` | 设为 `1` 时信任反向代理头（真实 IP、HTTPS 判断） |
| `COOKIE_SECURE` | `0` | 设为 `1` 时 Cookie 仅通过 HTTPS 发送 |
| `S3_ENDPOINT` | 不设置 | S3 兼容存储端点；和下面 4 项同时设置后启用 S3 存储 |
| `S3_BUCKET` | 不设置 | 桶名 |
| `S3_ACCESS_KEY_ID` | 不设置 | 访问密钥 ID |
| `S3_SECRET_ACCESS_KEY` | 不设置 | 访问密钥 |
| `S3_REGION` | `auto` | 签名区域；Prisma Object Store（Tigris）和 Cloudflare R2 用 `auto`，AWS S3 填所在区域（如 `us-east-1`） |
| `S3_FORCE_PATH_STYLE` | `0` | `0` = 虚拟主机风格（Prisma Object Store / AWS S3 用）；`1` = 路径风格（MinIO 等用） |
| `S3_PREFIX` | 空 | 对象键前缀（例如 `omnishare`） |

**对象存储（可选）**：`S3_ENDPOINT`、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 四项都设置后，文件本体全部存到 S3 兼容对象存储，本地 `DATA_DIR/files` 不再保存文件；不设置则使用本地磁盘。可接 Prisma Object Store、MinIO、Cloudflare R2、AWS S3 等任意 S3 兼容服务。

**PostgreSQL 数据库（可选）**：设置 `DATABASE_URL` 后，元数据（账号、会话、文件记录、分享链接、上传任务、下载日志、审计、令牌、站点设置）改存 PostgreSQL，启动时自动建表，无需手动执行 SQL。可接 Prisma Postgres、Neon、Supabase 或自建 PostgreSQL。不设置则使用 `DATA_DIR/omnishare.db` 的 SQLite。

**运行期设置（管理后台 → 站点设置，存入数据库、立即生效）**：站点名称、开放注册、邀请码、单文件上限（1 MB–100 GB）、新用户默认配额（0–100 TB）、回收站保留天数（1–3650）、上传分块大小（256 KB–64 MB）。

---

## 使用说明

### 首次使用

打开站点会进入初始化页，创建第一个管理员账号（用户名 2–24 位，支持中文 / 字母 / 数字）；初始化完成后即可登录。此后可在管理后台开启注册（可选邀请码）或直接创建用户。

### 上传与断点续传

1. 拖拽文件到页面，或点击右上角「上传文件」。大文件自动按分块上传（默认 4 MB / 块，使用对象存储时每块至少 5 MB）。
2. 上传中可**暂停 / 继续 / 取消**；失败可重试。
3. 如果在传输中**关闭或刷新了页面**：重新打开后，已上传的分块会保留在任务队列中（显示「已完成 x/y 块」）。点击「选择文件继续」，选中**同一个原文件**（会校验文件大小），即可只补传剩余分块并完成合并。
4. 未完成的上传 24 小时无活动后会自动清理。

### 文件夹、移动与复制

- 首页工具栏上方的 **「＋ 新建文件夹」** 在当前目录创建文件夹；点击文件夹卡片 / 行即可进入，顶部面包屑可跳回任意上级。
- 勾选文件后批量操作条里出现 **「移动到… / 复制到…」**（单个文件也可以在「⋯」菜单里操作）。弹窗里逐级浏览文件夹，「上一级」或点面包屑快速回退，底部按钮会写明将要移动到哪个目录；也可以点「新建文件夹」当场建一个新目录并选中它。
- 复制出来的副本命名为 `原名 (副本).后缀`，同名再复制会自动变成 `(副本 2)`、`(副本 3)`；复制会检查配额。
- 文件夹卡片「⋯」菜单：打开、重命名、移动到…、删除文件夹。删除文件夹会把其中的文件移入回收站（可恢复，恢复时若原文件夹已删则回到根目录）；不允许把文件夹移动到它自己或它的子文件夹里。

### 在线预览

直接点击文件卡片 / 列表行的任意位置即可打开预览（也可以点卡片上的「预览」按钮）。图片 / 视频 / 音频 / PDF 可拖动进度条；JSON 可切换树形与源码；ZIP 可浏览包内目录并继续预览其中的文件；PPTX 最多渲染 80 页，文本预览超过 3 MB 会提示下载。

### 分享文件

- **快速分享**：文件卡片上的「分享」按钮，或卡片「⋯」菜单里的「复制分享链接 / 复制直链（打开即下载）」。首次会创建一条永久有效、无密码的链接；再次点击复用已有的有效链接。
- **精细管理**：文件卡片 →「分享」（弹窗）可为该文件创建**多条**链接，每条独立设置：
  - 访问密码（可留空；可随机生成 8 位密码；创建后可「查看密码」）
  - 有效期（永久 / 1 天 / 7 天 / 30 天 / 自定义天数 1–3650）
  - 最多下载次数（留空不限）
  - 备注（最多 100 字）
  - 之后可「复制 / 直链 / 二维码 / 查看密码 / 停用启用 / 删除」
- 分享页地址为 `/f/<10位token>`，加 `?dl=1` 直接下载；「分享链接」视图可管理自己的全部分享。

### 回收站

删除文件先进入回收站，可按保留天数自动清理，也可手动恢复、彻底删除或清空。彻底删除 / 清空 / 自动清理会同时删除文件本体。

### API 令牌

「设置 → API 令牌」输入名称生成 `os_` 开头的令牌。令牌**只在创建时完整显示一次**。令牌权限与所属账号完全一致，可随时删除。

```bash
# 上传文件并顺手生成一条永久分享链接
curl -T ./report.zip \
  -H "Authorization: Bearer os_xxx" \
  "http://localhost:3000/api/v1/upload?name=report.zip&share=1"

# 列出文件
curl -H "Authorization: Bearer os_xxx" "http://localhost:3000/api/v1/files?q=report"
```

---

## 开放 API（v1）

除 `/api/v1/upload` 为原始二进制请求体外，其余均为 JSON；认证方式为 `Authorization: Bearer <令牌>`。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/me` | 当前用户、站点名称与限制（单文件上限、默认配额、分块大小） |
| GET | `/api/v1/files?q=&limit=` | 我的文件列表（`limit` 1–100，默认 50） |
| POST | `/api/v1/upload?name=<文件名>&share=1` | **上传单个文件**：请求体为文件原始字节，需带 `Content-Length`；`share=1` 时同时生成一条永久分享链接，返回 `{ file, share? }` |
| POST | `/api/v1/files/:id/share` | 为已有文件创建一条永久分享链接 |
| DELETE | `/api/v1/files/:id` | 把文件移入回收站 |
| GET | `/api/v1/files/:id/raw` | 预览 / 内联读取（支持 Range） |
| GET | `/api/v1/files/:id/download` | 下载（计数并记录下载日志） |

错误统一返回 `{ "error": "说明" }` 与对应 HTTP 状态码（400 / 401 / 403 / 404 / 410 / 413 / 429）。

---

## 安全与备份

- 密码加盐哈希存储；会话 Cookie 仅服务端可读；登录 / 注册 / 分享密码尝试均有速率限制
- 非安全请求做跨站同源校验；Bearer 令牌独立鉴权
- 所有文件按属主校验（他人文件一律 404）；管理员接口二次校验角色
- HTML / SVG 等可能执行脚本的内容以内联方式返回时附带沙箱限制；Markdown 预览清洗后渲染；预览库只从本机加载，不依赖外部 CDN
- **备份**：停止服务后直接备份整个 `DATA_DIR`（或热备数据库 + `secret.key` + `files/`）。`secret.key` 丢失后，已有分享密码原文将无法查看（不影响校验与下载）
- 反向代理部署请启用 HTTPS 并设置 `TRUST_PROXY=1`、`COOKIE_SECURE=1`

---

## License

[MIT](LICENSE) © 2026 OmniShare
