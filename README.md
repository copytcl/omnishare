# OmniShare · 全能文件分享站

> 上传文件 → 生成分享链接 → 在线预览 → 下载。OmniShare 是一个开箱即用的**自托管文件分享站**：多用户与配额、分块断点续传、可管理的多条分享链接（密码 / 到期 / 下载上限 / 停用）、浏览器端 15+ 格式在线预览、文件夹整理、回收站、收藏、API 令牌与开放 v1 API、管理后台、审计日志与统计，一条命令即可自托管；文件本体可存本地磁盘或 S3 兼容对象存储，元数据库可选 SQLite 或 PostgreSQL。

- 技术栈：**Node.js 22+（内置 `node:sqlite`，零原生依赖；Bun 运行时自动回退 `bun:sqlite`）+ Express 5 + 本地磁盘 / S3 兼容对象存储（Prisma Object Store 等）+ 元数据库可选 SQLite 或 PostgreSQL（Prisma Postgres）+ 无构建步骤的原生 JS 单页应用**
- 所有第三方预览库都从本机 `node_modules` 白名单分发（`/vendor/*`），**不依赖任何外部 CDN**
- 数据 100% 在自己的服务器上：`data/omnishare.db` + `data/files/`

---

## 目录

- [功能特性](#功能特性)
- [界面截图](#界面截图)
- [快速开始](#快速开始)
- [Docker 部署](#docker-部署)
- [环境变量](#环境变量)
- [使用说明](#使用说明)
- [开放 API（v1）](#开放-apiv1)
- [HTTP API 一览](#http-api-一览)
- [项目结构](#项目结构)
- [测试](#测试)
- [安全与备份](#安全与备份)
- [已知限制与路线图](#已知限制与路线图)
- [License](#license)

---

## 功能特性

**文件与上传**

- 拖拽到页面任意位置上传，或点击「上传文件」；多文件队列、实时进度 / 速度 / 剩余时间
- **分块上传 + 断点续传**：默认 4 MB 分块（使用对象存储时每块至少 5 MB）、浏览器端 3 块并发；支持暂停 / 继续 / 取消 / 重试
- **关闭或刷新页面后续传**：重新打开后上传任务会留在队列里，点击「选择文件继续」并选中原文件即可从已完成的分块继续（服务端按分块落盘，已收到的块不会重传）；也可以直接用上传按钮重新选择同一个文件，会自动接到这条待续传任务上继续传
- **后台上传（Background Fetch）**：在支持 Background Fetch 的浏览器（Chrome / Edge / Opera / 三星浏览器，Android 74+）里，上传分块交给浏览器的 Service Worker 后台任务传输——切到其他应用、锁屏都继续传，关掉页面也会传完（系统通知栏显示进度），传完由 Service Worker 自动调用合并接口；重新打开页面时正在进行的后台任务会自动接回队列显示进度；浏览器或系统把后台任务取消时，任务自动标为「后台上传被浏览器取消」，点重试即可从断点继续；暂停 / 取消不调用浏览器的 abort() 接口（Chrome Android 上调用该接口会闪退），而是由服务端拒绝后续分块，让浏览器后台任务自然结束；Chrome 的结束通知可手动划掉，约 1 小时内自动清除
- **不支持后台上传的浏览器**：退回页面内分块上传；上传期间用 Screen Wake Lock 保持屏幕常亮（离开页面自动释放）；切到后台被系统掐断时，回到页面自动从断点续传
- 单文件默认上限 2 GB（管理后台可调 1 MB–100 GB）；上传大小校验、配额校验；本地存储时整文件 SHA-256 落库
- 下载支持 HTTP `Range`（拖动进度条 / 断点下载）、`HEAD`、RFC 5987 中文文件名、按类型设置安全响应头（HTML/SVG 等走 `Content-Security-Policy: sandbox`）
- **文件存储可选本地磁盘或 S3 兼容对象存储**：设置 `S3_*` 环境变量后，文件本体改存 S3 桶（Prisma Object Store / MinIO / R2 / AWS S3），上传 / Range 预览 / 下载 / ZIP 打包 / 删除全部走对象存储；上传时每个分块由服务端直接写入对象存储的 Multipart Upload（整块经内存中转，不落本机临时盘），上传大小不受服务器剩余磁盘限制，取消 / 过期上传会自动中止并清掉桶里未完成的分块
- **元数据库可选 SQLite 或 PostgreSQL（Prisma Postgres）**：设置 `DATABASE_URL` 即自动切换到 PostgreSQL 并自动建表（账号、文件记录、分享链接、审计全部持久化）；不设置则使用零依赖的 SQLite 文件

**文件管理**

- 网格 / 列表两种视图；按类型筛选、按上传时间 / 更新时间 / 名称 / 大小 / 下载次数排序，升降序切换
- **文件夹**：新建 / 重命名 / 移动 / 删除，支持多层嵌套；顶部面包屑导航与「返回上一级」；在哪个文件夹里上传，文件就存进哪个文件夹
- **移动与复制**：单个或勾选多个文件后「移动到… / 复制到…」，在文件夹选择器里逐级浏览、也能当场新建文件夹；复制会生成「文件名 (副本)」并自动去重编号；文件夹本身同样可以移动（禁止移入自身或子文件夹）
- 点击文件卡片 / 列表行的任意位置即可**直接预览**，不用先找「预览」按钮
- 全文搜索文件名（跨文件夹）、分页；批量选择后**打包成 ZIP 下载**（流式生成，不占内存）或**逐个下载原文件**；所有下载都是浏览器原生下载链接（不经过页面 JS 读入内存），交给浏览器下载管理器接管——切到其他应用、锁屏充电时下载也会继续，页面关掉也能下完、批量移动到 / 复制到…、批量收藏、批量移入回收站、批量恢复 / 彻底删除
- 「我的收藏」视图（星标）
- **回收站**：软删除、可恢复；删除文件夹时其中的文件一并进入回收站（文件夹本身立即删除，恢复文件时若原文件夹已删除则回到根目录）；超过保留天数（默认 30 天，可调）自动清理；可一键清空
- 重命名；卡片展示文件大小、类型、上传时间、下载次数与分享条数

**分享链接**

- 一键复制分享链接（`/f/<10位token>`）与直链（`?dl=1` 打开即下载），二次点击会复用已有的有效链接
- **一个文件可以有多条分享链接**，每条独立配置：访问密码（可随机生成、可点眼睛查看原文）、有效期（1 / 7 / 30 天或自定义天数）、最多下载次数、备注、停用 / 启用、删除
- 分享状态自动判定：`有效 / 已过期 / 已停用 / 次数用完`；过期、停用、用完都会返回友好的状态页（410）
- 带密码的分享页：未解锁返回 401 密码页 → 提交后写入 7 天有效的解锁 Cookie（HMAC 签名，按分享 ID 绑定）
- 分享二维码（本地生成 SVG，不依赖外网）
- 「分享链接」管理视图：集中查看全部分享、访问 / 下载次数、到期时间、复制、打开、停用、删除

**在线预览（15+ 格式，全部在浏览器本地完成）**

| 类型 | 说明 |
| --- | --- |
| 图片 | JPG / PNG / GIF / WebP / SVG / BMP 等（> 15 MB 不生成缩略图） |
| HEIC / TIFF | 浏览器原生不支持时用 `heic2any` / `UTIF.js` 解码 |
| 视频 / 音频 | HTML5 播放器，支持 Range 拖动 |
| PDF | 浏览器内置 PDF 阅读器 |
| Word (.docx) | `mammoth.js` 转 HTML |
| Excel (.xlsx/.xls) / CSV | `xlsx` 解析为表格，多工作表切换 |
| PPT (.pptx) | 自研渲染（JSZip + DOMParser）：文字、图片、表格，最多 80 页 |
| Markdown | `marked` + `DOMPurify` 清洗后渲染 |
| JSON | 语法高亮 + 可折叠树形视图 |
| 代码 / 文本 | `highlight.js` 高亮（450 KB 以下），文本预览上限 3 MB |
| ZIP | 列出压缩包目录，并可在弹窗中预览包内文件 |
| EPUB | `epubjs` 阅读器（目录、翻页） |

**多用户与权限**

- 首次访问引导初始化管理员；支持 **开放注册 + 邀请码**（管理后台开关）
- 每个用户独立空间；管理员可设置每用户存储配额（0 = 不限制，留空 = 跟随站点默认配额）
- 登录失败限流、注册限流、分享密码尝试限流；修改密码后其它设备会话全部失效；管理员可停用 / 删除账号

**管理后台**

- 用户管理：新建 / 编辑 / 重置密码 / 调整角色与配额 / 停用 / 删除（删除会一并清理其文件与存储）
- 站点设置：站点名称、开放注册、邀请码、单文件上限、默认配额、回收站保留天数、上传分块大小（改完立即生效，无需重启）
- 数据概览：用户数、文件数、存储用量、下载次数、有效分享、磁盘可用空间、用户空间占用、下载排行、最近操作
- 审计日志：登录、注册、上传、删除、分享、管理操作等全量记录，分页查看（含 IP）

**开发者与自动化**

- **API 令牌**：在设置页生成 `os_` 开头的令牌（只在创建时显示一次），用 `Authorization: Bearer` 调用 `/api/v1/*`
- 一条 `curl` 命令即可上传并顺手生成分享链接；`/api/v1` 的权限与令牌所属账号一致

**体验**

- 深色 / 浅色 / 跟随系统三套主题，响应式布局（手机端抽屉侧栏 + 双列卡片）
- 中文本地化界面、Toast 提示、「更多」上下文菜单、确认弹窗、拖拽遮罩、空状态引导

---

## 界面截图

| | |
| --- | --- |
| ![文件列表](screenshots/02-files.png) 文件视图：统计卡片、存储分布、上传队列、网格卡片 | ![列表视图](screenshots/03-files-list.png) 列表视图：筛选、排序、批量操作 |
| ![图片预览](screenshots/04-preview-image.png) 在线预览：图片 | ![Markdown 预览](screenshots/05-preview-markdown.png) 在线预览：Markdown |
| ![分享管理弹窗](screenshots/07-share-modal.png) 分享弹窗：多条链接、密码 / 有效期 / 次数 / 停用 | ![分享链接视图](screenshots/08-shares.png) 分享链接集中管理 |
| ![分享密码页](screenshots/15-share-password.png) 公开分享页：密码验证 | ![分享落地页](screenshots/16-share-page.png) 公开分享页：在线预览 + 下载 |
| ![断点续传：暂停](screenshots/17-upload-paused.png) 分块上传暂停（已传 50%，服务端已保存 6/12 块） | ![断点续传：刷新后继续](screenshots/18-upload-resume-prompt.png) 刷新页面后选择原文件继续 |
| ![管理后台概览](screenshots/13-admin-overview.png) 管理后台：数据概览 | ![审计日志](screenshots/14-admin-audit.png) 管理后台：审计日志 |
| ![用户管理](screenshots/11-admin-users.png) 管理后台：用户与配额 | ![站点设置](screenshots/12-admin-settings.png) 管理后台：站点设置 |
| ![设置页](screenshots/09-settings.png) 个人设置：资料 / 密码 / 主题 / API 令牌 | ![浅色主题](screenshots/10-light-theme.png) 浅色主题 |
| ![初始化](screenshots/01-setup.png) 首次启动：初始化管理员 | ![移动端](screenshots/19-mobile-files.png) 移动端适配 |
| ![文件夹](screenshots/21-folders.png) 文件夹：网格卡片与「新建文件夹」 | ![文件夹视图](screenshots/22-folder-view.png) 文件夹内：面包屑导航 |
| ![移动 / 复制选择器](screenshots/23-folder-picker.png) 移动 / 复制目标选择器（可当场新建文件夹） | ![移动端侧栏](screenshots/20-mobile-sidebar.png) 移动端侧栏 |

> 其余截图见 [`screenshots/`](screenshots/)：JSON / 代码预览、上传续传提示、移动端侧栏等。所有截图均由 Playwright 对真实运行的实例拍摄。

---

## 快速开始

**环境要求**：Node.js ≥ 22.5（使用内置 `node:sqlite`，不需要编译任何原生模块；启动时的 `ExperimentalWarning` 属于正常提示）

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
npm run dev      # 开发模式（node --watch，改代码自动重启）
npm test         # 运行全部自动测试（33 个用例：15 组冒烟 + 8 组 S3 模拟 + 8 组文件夹 + 2 组平台变量识别，使用临时数据目录）
npm run seed     # 生成演示数据（幂等：已存在则跳过）
```

---

## Docker 部署

```bash
# 方式一：docker compose（推荐）
docker compose up -d --build
# 数据持久化在 ./data（容器内 /data）

# 方式二：docker run
docker build -t omnishare:1.0.0 .
docker run -d --name omnishare --restart unless-stopped \
  -p 3000:3000 -v "$(pwd)/data:/data" omnishare:1.0.0
```

- 镜像基于 `node:22-alpine`，以非 root 用户 `node` 运行，内置 `HEALTHCHECK`（`/api/health`）
- 首次启动后打开 `http://服务器IP:3000` 初始化管理员
- 放在 Nginx / Caddy / Cloudflare 后面时：设置 `TRUST_PROXY=1`，HTTPS 访问时再设置 `COOKIE_SECURE=1`

Nginx 反向代理示例（注意关闭上传缓冲，否则大文件分块会被缓存到临时文件）：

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

## Prisma Compute 部署（免费档，可选）

Prisma Compute 免费档就能跑（每月 100 万次请求、360 GB·小时内存、4 个活跃 vCPU·小时、10 GB 出站流量），全程在网页上点鼠标即可：

1. 把仓库推送到 GitHub（本仓库）；打开 <https://console.prisma.io> → **New Project** → 选择这个仓库（Prisma Builds，默认 `npm ci` + `npm start`，无需改构建命令）。
2. **零配置部署**：Prisma Compute 为每个服务自动注入一组 `COMPOSER_<服务名>_*` 资源变量：平台自动开通的 Prisma Postgres 连接串（`_DB_URL`）、Object Store 的端点 / 桶 / 密钥（`_STORE_URL`、`_STORE_BUCKET`、`_STORE_ACCESSKEYID`、`_STORE_SECRETACCESSKEY`）、监听端口（`_PORT`）和访问地址（`_ORIGIN`）。OmniShare 1.0.9 起自动识别这组变量：元数据存 Prisma Postgres、文件本体存 Object Store、数据目录使用系统临时目录、默认信任反向代理且 Cookie 仅走 HTTPS，连接仓库后直接部署，无需填写变量。
3. 点 **Deploy**，等状态变成 Live，打开分配的 `*.prisma.build` 域名按引导创建管理员即可。

> **手动变量优先**：手动设置 `DATABASE_URL`、`S3_ENDPOINT` / `S3_BUCKET` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`、`PORT`、`DATA_DIR`、`TRUST_PROXY`、`COOKIE_SECURE` 时使用手动设置的值（用于接入外部数据库 / 对象存储）。`MAX_UPLOAD_MB`、`DEFAULT_QUOTA_MB`、`CHUNK_SIZE_MB` 无平台默认值，通过环境变量设置。

> **持久化**：Prisma Compute 无持久文件系统。零配置模式下元数据存 Prisma Postgres、文件本体存 Object Store，**重新部署不丢失数据**；对象存储模式下分块直接写入桶里，不占本机磁盘（本地存储模式的临时分块目录仅在部署期间存在）。
>
> 兼容性：Prisma Compute 的运行时是 Bun（不是 Node）。本项目已做兼容：`server/db.js` 在 `node:sqlite` 不可用时自动回退到 `bun:sqlite`（配置 `DATABASE_URL` 时用纯 JS 的 `pg` 驱动，Node 和 Bun 通用）；已用 Bun 1.3.3 逐个测试文件运行全部 33 组测试通过（冒烟 15 + S3 模拟 8 + 文件夹 8 + COMPOSER 变量 2）。

---

## 环境变量

可以在 `.env` 中配置（已存在的系统环境变量优先），或直接通过 `docker compose` 的 `environment` 传入。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `./data` | 数据目录：`omnishare.db` 数据库（未设置 `DATABASE_URL` 时）、`secret.key` 密钥、`files/` 文件本体、`tmp/` 上传临时分块 |
| `DATABASE_URL` | 不设置 | PostgreSQL 连接串（如 Prisma Postgres 的 `postgres://USER:PASSWORD@pooled.db.prisma.io:5432/postgres?sslmode=require`）；设置后元数据改存 PostgreSQL 并自动建表，不设置则用 `DATA_DIR` 里的 SQLite |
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
| `S3_FORCE_PATH_STYLE` | `0` | `0` = 虚拟主机风格（`bucket.endpoint/key`，Prisma Object Store / AWS S3 用）；`1` = 路径风格（`endpoint/bucket/key`，MinIO 等用） |
| `S3_PREFIX` | 空 | 对象键前缀（例如 `omnishare`） |

**Prisma Compute 零配置**：部署在 Prisma Compute 上时，平台会自动注入 `COMPOSER_<服务名>_*` 变量（`_DB_URL`、`_STORE_URL`、`_STORE_BUCKET`、`_STORE_ACCESSKEYID`、`_STORE_SECRETACCESSKEY`、`_PORT`、`_ORIGIN`），程序检测到后会自动当作 `DATABASE_URL`、`S3_*`、`PORT` 使用（`DATA_DIR` 默认用系统临时目录，`TRUST_PROXY` / `COOKIE_SECURE` 默认开）；手动设置的标准变量优先。

**对象存储（可选）**：`S3_ENDPOINT`、`S3_BUCKET`、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` 四项都设置后，文件本体（上传 / 预览 / Range / 下载 / ZIP 打包 / 删除）全部改走 S3 兼容对象存储，本地 `DATA_DIR/files` 不再保存文件；不设置则仍使用本地磁盘，行为不变。可接 Prisma Object Store（在 Prisma Console 建 Bucket → Mint access key 拿到 endpoint / bucketName / accessKeyId / secretAccessKey），也可接 MinIO、Cloudflare R2、AWS S3 等任意 S3 兼容服务。

**PostgreSQL 数据库（可选）**：设置 `DATABASE_URL` 后，元数据（账号、会话、文件记录、分享链接、上传任务、下载日志、审计、令牌、站点设置）改存 PostgreSQL，启动时自动建表，无需手动执行 SQL。可接 **Prisma Postgres**（Console → Connect to your database → 生成连接串，复制 `postgres://` 开头的那条）、Neon、Supabase 或自建 PostgreSQL（`postgres://user:pass@host:5432/dbname`）。`pg` 驱动为纯 JS，Node 与 Bun 通用；空闲连接 15 秒自动释放，适配 Prisma Postgres 的空闲断开策略。不设置则仍使用 `DATA_DIR/omnishare.db` 的 SQLite，行为不变。

**运行期设置（管理后台 → 站点设置，存入数据库、立即生效）**：站点名称、开放注册、邀请码、单文件上限（1 MB–100 GB）、新用户默认配额（0–100 TB）、回收站保留天数（1–3650）、上传分块大小（256 KB–64 MB）。

---

## 使用说明

### 首次使用

打开站点会进入初始化页，创建第一个管理员账号（用户名 2–24 位，支持中文 / 字母 / 数字）；初始化完成后即可登录。此后可在管理后台开启注册（可选邀请码）或直接创建用户。

### 上传与断点续传

1. 拖拽文件到页面，或点击右上角「上传文件」。大文件自动按分块上传（默认 4 MB / 块、使用对象存储时每块至少 5 MB，最多 3 块并发）。
2. 上传中可**暂停 / 继续 / 取消**；失败可重试。
3. 如果在传输中**关闭或刷新了页面**：重新打开后，已经上传到服务器的分块会保留在任务队列中（显示「已完成 x/y 块」）。点击「选择文件继续」，选中**同一个原文件**（会校验文件大小），即可只补传剩余分块并完成合并。
4. 本地存储时，服务端对分块采用「临时文件 + 校验长度后原子改名」的方式落盘；使用对象存储时，每个分块校验长度后整块上传到 S3 的 Multipart Upload 并记下 ETag，本机不落盘。中断的半块不会被计入，合并时缺块返回 409；24 小时未活动的未完成上传会被自动清理（对象存储下同时中止 Multipart Upload，释放已传分块）。

### 文件夹、移动与复制

- 首页工具栏上方的 **「＋ 新建文件夹」** 在当前目录创建文件夹；点击文件夹卡片 / 行即可进入，顶部面包屑可跳回任意上级。
- 勾选文件后批量操作条里出现 **「移动到… / 复制到…」**（单个文件也可以在「⋯」菜单里操作）。弹窗里逐级浏览文件夹，「上一级」或点面包屑快速回退，底部按钮会写明将要移动到哪个目录；也可以点「新建文件夹」当场建一个新目录并选中它。
- 复制出来的副本命名为 `原名 (副本).后缀`，同名再复制会自动变成 `(副本 2)`、`(副本 3)`；复制在本站内部重新拷贝一份文件本体，会检查配额。
- 文件夹卡片「⋯」菜单：打开、重命名、移动到…、删除文件夹。删除文件夹会把其中的文件移入回收站（可恢复，恢复时若原文件夹已删则回到根目录）；不允许把文件夹移动到它自己或它的子文件夹里。

### 在线预览

直接点击文件卡片 / 列表行的任意位置即可打开预览（也可以点卡片上的「预览」按钮）。预览全部在浏览器完成：服务端只以 `raw` 内联模式提供文件流（图片 / 视频 / 音频 / PDF 可拖动进度条）。JSON 可切换树形与源码；ZIP 可浏览包内目录并继续预览其中的文件；PPTX 最多渲染 80 页、文本高亮上限 450 KB、文本预览超过 3 MB 会截断并提示下载。

### 分享文件

- **快速分享**：文件卡片上的「分享」按钮，或卡片「⋯」菜单里的「复制分享链接 / 复制直链（打开即下载）」。首次会创建一条永久有效、无密码的链接；再次点击复用已有的有效链接。
- **精细管理**：文件卡片 →「分享」（弹窗）可为该文件创建**多条**链接，每条独立设置：
  - 访问密码（可留空；点骰子生成随机 8 位密码；创建后可「查看密码」）
  - 有效期（永久 / 1 天 / 7 天 / 30 天 / 自定义天数 1–3650）
  - 最多下载次数（留空不限）
  - 备注（最多 100 字）
  - 之后可「复制 / 直链 / 二维码 / 查看密码 / 停用启用 / 删除」
- 分享页地址为 `/f/<10位token>`，加 `?dl=1` 直接下载；「分享链接」视图可管理自己的全部分享。

### 回收站

删除文件先进入回收站（不占回收站之外的额外空间），可按保留天数自动清理，也可手动恢复、彻底删除或清空。彻底删除 / 清空 / 自动清理会同时删除磁盘上的文件本体。

### API 令牌

「设置 → API 令牌」输入名称生成 `os_` 开头的令牌。令牌**只在创建时完整显示一次**，服务端仅存 SHA-256 哈希。令牌权限与所属账号完全一致，可随时删除。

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

除 `/api/v1/upload` 为原始二进制请求体外，其余均为 JSON；认证方式为 `Authorization: Bearer <令牌>`（也可带登录 Cookie）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/me` | 当前用户、站点名称与限制（单文件上限、默认配额、分块大小） |
| GET | `/api/v1/files?q=&limit=` | 我的文件列表（`limit` 1–100，默认 50） |
| POST | `/api/v1/upload?name=<文件名>&share=1` | **流式上传单个文件**：请求体为文件原始字节，必须带 `Content-Length`；`share=1` 时同时生成一条永久分享链接，返回 `{ file, share? }` |
| POST | `/api/v1/files/:id/share` | 为已有文件创建一条永久分享链接 |
| DELETE | `/api/v1/files/:id` | 把文件移入回收站 |
| GET | `/api/v1/files/:id/raw` | 预览 / 内联读取（支持 Range） |
| GET | `/api/v1/files/:id/download` | 下载（计数 + 记录下载日志） |

错误统一返回 `{ "error": "说明" }` 与对应 HTTP 状态码（400 / 401 / 403 / 404 / 410 / 413 / 429）。

---

## HTTP API 一览

会话类接口使用 `os_sid` HttpOnly Cookie；非安全方法会做同源校验（跨站请求返回 403），Bearer 令牌请求不受影响。

**认证 `/api/auth`**

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/me` | 当前用户 + 站点信息（未初始化时 `setupRequired: true`） |
| POST | `/setup` | 首次初始化管理员（仅当没有任何用户） |
| POST | `/login` / `/logout` | 登录（限流 10 次 / 10 分钟）/ 退出 |
| POST | `/register` | 注册（需开启注册；配置了邀请码时必须正确） |
| POST | `/password` | 修改密码（其它设备会话失效） |
| PATCH | `/profile` | 修改显示名称 |

**分块上传 `/api/uploads`**（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/` | `{name,size,mime,folderId?}` → `{upload:{id,chunkSize,totalChunks,received}}`，校验单文件上限与配额；`folderId` 指定存入的文件夹（缺省为根目录） |
| GET | `/` | 未完成的上传任务（刷新后续传用） |
| GET | `/:id` | 单个上传任务与已收到分块 |
| PUT | `/:id/chunks/:index` | 上传一块（`application/octet-stream`，`Content-Length` 必须等于该块期望大小） |
| POST | `/:id/complete` | 合并分块并生成文件；缺块返回 409 `{missing:[...]}`（对象存储下由 S3 CompleteMultipartUpload 合并） |
| DELETE | `/:id` | 取消上传并清理临时分块（对象存储下中止 Multipart Upload，桶里不留碎片） |

**文件 `/api/files`**（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/?view=files\|starred\|trash&folder=&q=&kind=&sort=created\|updated\|name\|size\|downloads&order=asc\|desc&page=&pageSize=` | 列表（`kind`: image/video/audio/doc/archive/code/other）；`folder=<文件夹id>` 只列该文件夹，返回还附带 `folders`（子文件夹）、`path`（面包屑路径）、`currentFolder`；带 `q` 时跨全部文件夹搜索 |
| POST | `/zip` | `{ids}` 批量打包为 ZIP 下载（流式生成，返回 `application/zip`） |
| POST | `/zip-ticket` | `{ids}` 换取打包下载票据（10 分钟有效、绑定当前用户），返回 `{ticket, url}` |
| GET | `/zip?ticket=` | 用票据触发原生下载（浏览器下载管理器接管，切后台 / 锁屏继续下载） |
| DELETE | `/trash` | 清空回收站 |
| POST | `/batch` | `{action: "trash"\|"restore"\|"delete"\|"star"\|"unstar", ids}` |
| POST | `/move` | `{ids?, folderIds?, targetId?}` 把文件 / 文件夹移动到 `targetId` 对应的文件夹（`null` = 根目录）；文件与文件夹可同时传；文件夹禁止移入自身或后代 |
| POST | `/copy` | `{ids, targetId?}` 复制文件生成副本（新 id、新存储对象，名字加 `(副本)` 自动去重）；`targetId` 省略 = 复制到原文件夹，`null` = 根目录；校验配额 |
| GET | `/:id` | 文件详情 |
| PATCH | `/:id` | `{name?, starred?}` |
| DELETE | `/:id` | 移入回收站（软删除） |
| POST | `/:id/restore` | 从回收站恢复 |
| DELETE | `/:id/permanent` | 彻底删除（含磁盘文件） |
| GET | `/:id/raw` | 内联流（支持 Range / HEAD）；`?dl=1` 作为下载计数 |
| GET | `/:id/download` | 下载（`Content-Disposition: attachment`） |

**文件夹 `/api/folders`**（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/tree` | 全部未删除文件夹（含 `parentId`、`fileCount`），前端拼树、移动 / 复制选择器用 |
| POST | `/` | `{name, parentId?}` 新建文件夹（同目录重名返回 409） |
| PATCH | `/:id` | `{name}` 重命名（同目录重名返回 409） |
| POST | `/:id/move` | `{targetId?}` 移动文件夹（`null` = 根目录；移入自身或后代返回 400） |
| DELETE | `/:id` | 删除文件夹及整棵子树；其中未删除的文件全部移入回收站，返回 `{filesTrashed, foldersRemoved}` |

**分享 `/api`**（需登录）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET / POST | `/files/:id/shares` | 某文件的全部分享 / 新建一条分享 |
| POST | `/files/:id/quick-link` | 复用已有有效分享或新建永久链接 → `{share, created}` |
| GET | `/shares` | 我创建的全部分享（含文件信息） |
| PATCH | `/shares/:id` | 更新 `password`、`expiresInDays` / `expiresAt`、`maxDownloads`、`note`、`disabled` 中任意字段 |
| DELETE | `/shares/:id` | 删除分享链接 |
| POST | `/shares/:id/reveal` | 查看分享密码原文（仅文件所有者） |

**公开分享 `/f/:token`**：`GET /f/:token`（`?dl=1` 直接下载）、`POST /f/:token/unlock`（表单 `password`、`next`）、`GET /f/:token/download`、`GET /f/:token/raw`。

**令牌 `/api/tokens`**：`GET /`、`POST / {name}`（返回一次性完整令牌）、`DELETE /:id`。

**管理 `/api/admin`**（仅管理员）：`GET /users`、`POST /users`、`PATCH /users/:id`、`DELETE /users/:id`、`GET /settings`、`PUT /settings`、`GET /overview`、`GET /audit?page=`。

**其他**：`GET /api/health`（免登录）、`GET /api/stats`（当前用户统计：文件数、存储、下载、分享、类型分布、14 天趋势）。

---

## 项目结构

```
omnishare/
├── server/
│   ├── index.js            # 应用组装：安全头、静态资源、/vendor 白名单、路由挂载、错误处理、维护任务
│   ├── config.js           # 环境变量 / .env 解析、目录与密钥
│   ├── db.js               # 数据层：SQLite（node:sqlite / bun:sqlite 双运行时）或 PostgreSQL（DATABASE_URL，pg 驱动），含表结构、设置、配额、审计
│   ├── auth.js             # 会话、限流、CSRF、分享解锁 Cookie、API 令牌
│   ├── storage.js          # 文件存储层：本地磁盘 / S3 兼容对象存储（Range / HEAD / CSP sandbox）
│   ├── media.js            # 扩展名 → 预览类型 / 文件大类 / MIME
│   ├── serialize.js        # 输出结构（文件、分享状态、用户）
│   ├── pages.js            # 服务端渲染的公开分享页 / 密码页 / 状态页
│   ├── maintenance.js      # 过期回收站清理
│   └── routes/             # auth / uploads / files / folders / shares / public / admin / stats / tokens
├── public/
│   ├── index.html          # SPA 外壳
│   ├── sw.js               # Service Worker（只处理后台上传 Background Fetch 事件，由 /sw.js 提供）
│   └── assets/
│       ├── app.js          # 单页应用（登录、文件、上传队列、预览弹窗、分享、设置、管理后台）
│       ├── app.css         # 设计系统（深 / 浅主题、响应式）
│       ├── preview.js/.css # 15+ 格式浏览器端预览（window.OmniPreview）
│       ├── share.js/.css   # 公开分享页脚本与样式
│       └── favicon.svg
├── scripts/seed-demo.js    # 生成演示数据（含迷你 PNG 生成器）
├── test/smoke.test.js      # 本地存储冒烟测试（真实启动服务，14 组用例）
├── test/s3.test.js         # S3 存储后端测试（内存版 S3 服务，8 组用例）
├── test/folders.test.js    # 文件夹功能测试（文件夹增删改移、文件移动 / 复制、回收站回退、权限隔离，8 组用例）
├── test/composer-env.test.js # Prisma Compute 平台变量（COMPOSER_*）自动识别测试（2 组用例）
├── test/pg-helper.js       # 可选：设置 TEST_DATABASE_URL 后让测试改跑 PostgreSQL 后端
├── screenshots/            # Playwright 实拍界面截图
├── Dockerfile / docker-compose.yml / .dockerignore
├── .env.example / .gitignore
├── package.json
└── LICENSE (MIT)
```

数据目录（默认 `./data`，Docker 中为 `/data`）：

```
data/
├── omnishare.db      # SQLite（WAL 模式；设置 DATABASE_URL 后不再使用）：用户、会话、文件、文件夹、分享、上传任务、下载日志、审计、令牌、设置
├── secret.key        # 服务器密钥（AES-256-GCM 加密存储分享密码原文），务必和数据库一起备份
├── files/ab/<id>     # 文件本体（按 id 前两位分目录）
└── tmp/<uploadId>/   # 上传中的分块临时目录（仅本地存储模式）
```

---

## 测试

```bash
npm test
```

`test/smoke.test.js` 使用 Node 内置测试运行器，在**临时数据目录**启动一个真实服务实例（256 KB 分块），覆盖 14 组用例（本地磁盘存储）：

1. 健康检查与初始化状态
2. 初始化管理员（以及禁止重复初始化）
3. 分块上传（乱序上传、断点信息、缺块 409、幂等重传、合并后 SHA-256 校验）
4. Range 请求、下载计数与直链
5. 快速分享链接（复用逻辑）与公开分享页
6. 带密码 / 有效期 / 下载上限的分享（401 密码页 → 解锁 Cookie → 下载 1 次后 410 → 提高上限 → 停用 / 启用 → 删除）
7. 文件列表、筛选、收藏、中文搜索、重命名、统计
8. 回收站：软删除、恢复、批量 ZIP、批量操作、彻底删除、清空
9. 普通用户、配额限制（413）、权限隔离（403 / 404）
10. 站点设置、开放注册与邀请码
11. 修改密码（其它会话失效）、资料、停用 / 启用账号
12. API 令牌与 `/api/v1`（流式上传、分享、下载、越权 404、吊销 401）
13. 页面与静态资源（SPA、预览库、路径穿越防护、404 JSON）
14. 退出登录后会话失效

`test/s3.test.js` 启动一个内存版 S3 兼容服务（实现 PUT / 带 Range 的 GET / HEAD / DELETE），设置 `S3_*` 环境变量后加载应用，再覆盖 7 组用例：S3 后端启用、分块上传后对象带前缀写入桶且本地不留文件、Range/HEAD/下载、公开分享页、ZIP 从 S3 读流、v1 API 上传/下载/彻底删除同步删桶对象、桶中对象缺失时返回 404。

`test/folders.test.js` 另起一个真实服务实例，覆盖 8 组用例：新建嵌套文件夹 / 重名校验 / 树接口、上传到指定文件夹与按文件夹列举（含路径与跨文件夹搜索）、文件移动、复制（副本命名去重、内容一致、省略目标复制到原文件夹）、文件夹重命名与移动（禁止移入自身或后代）、文件 + 文件夹混合多选移动、删除文件夹（文件进回收站、恢复回根目录、已删文件夹 404）、多用户权限隔离。`test/composer-env.test.js` 在子进程里带 `COMPOSER_*` 环境变量导入配置，验证自动采用平台注入的数据库 / 对象存储 / 端口、默认值（临时数据目录、信任反代、Cookie 安全）以及手动变量优先、普通自托管默认值不变。

`npm test` 共 31 个用例全部通过；Bun 下逐个文件运行也都通过。

**PostgreSQL 后端测试**：设置 `TEST_DATABASE_URL` 指向一个**测试专用** PostgreSQL 库（会清空其 `public` schema），同一套 21 组用例会改跑 PostgreSQL 后端（工作区外网不可用时可用 `embedded-postgres` 起一个本地 PostgreSQL）：

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/omnishare_test npm test -- --test-concurrency=1
```

原有 21 组用例已用真实 PostgreSQL（19.0，embedded-postgres 官方二进制）验证全部通过；文件夹相关 SQL 同样只使用 PostgreSQL 12+ 标准语法（`ALTER TABLE ... ADD COLUMN IF NOT EXISTS` 旧库迁移、`CREATE INDEX IF NOT EXISTS`）。

此外，界面部分用 Playwright（Chromium）对真实实例做过端到端验证并拍摄了 `screenshots/` 中的全部截图，覆盖：初始化 → 登录 → 分块上传（600 KB / 3 MB / 12 块）→ 暂停（服务端已保存 6/12 块）→ 继续 → 刷新页面后选择原文件续传 → 图片 / Markdown / JSON 预览 → 创建带密码分享 → 密码页解锁 → 分享页渲染 → 回收站恢复 → 管理员新建用户 → 普通用户登录 → 移动端布局 → 浅色主题切换。

---

## 安全与备份

- 密码使用 `scrypt` 加盐哈希；会话 Cookie 为 `HttpOnly` + `SameSite=Lax`（HTTPS 下可加 `Secure`）；登录 / 注册 / 分享密码尝试均有速率限制
- 非安全方法做同源校验（Origin / Sec-Fetch-Site），防止跨站请求伪造；Bearer 令牌请求独立鉴权
- 所有文件按属主校验（他人文件一律 404，不泄露是否存在）；管理员接口二次校验角色
- 上传文件名清洗（去除路径分隔符与控制字符）；存储键限定为 `[a-z0-9]{1,4}/[a-z0-9]{6,40}`，防止路径穿越；`/vendor/*` 为固定白名单
- HTML / SVG / XML 等可能执行脚本的内容以内联方式返回时附带 `Content-Security-Policy: sandbox; default-src 'none'`；Markdown 等预览 HTML 经 `DOMPurify` 清洗；预览库只从本机 `/vendor/*` 白名单加载
- **备份**：停止服务后直接备份整个 `DATA_DIR`（或热备 `omnishare.db*` + `secret.key` + `files/`）。`secret.key` 丢失后，已有分享密码原文将无法查看（不影响校验与下载）
- 反向代理部署请启用 HTTPS 并设置 `TRUST_PROXY=1`、`COOKIE_SECURE=1`

---

## 已知限制与路线图

- 文件存储支持本地磁盘或 S3 兼容对象存储；元数据库支持 SQLite（默认）或 PostgreSQL（设置 `DATABASE_URL`，如 Prisma Postgres）——同时配置 S3 + `DATABASE_URL` 后，Prisma Compute 上重新部署也不会丢数据
- 对象存储模式下上传合并仍需要本地临时目录（`DATA_DIR/tmp`）中转
- Prisma Compute 免费档没有持久磁盘，只适合演示；长期使用请用 Docker / VPS（见「Prisma Compute 部署」）
- 默认数据库为单个 SQLite 文件（适合个人 / 小团队）；需要多实例水平扩展或托管持久化时请设置 `DATABASE_URL` 切到 PostgreSQL
- `/api/v1/upload` 为单请求流式上传，不支持分块续传（浏览器端上传才支持分块 + 断点续传）
- 大文档（> 50 MB）在分享页不会自动预览（仍可下载）；PPTX 最多渲染 80 页
- 暂无邮件通知、团队空间、WebDAV；欢迎按 `server/routes` + `public/assets/app.js` 的模块化结构继续扩展

---

## License

[MIT](LICENSE) © 2026 OmniShare