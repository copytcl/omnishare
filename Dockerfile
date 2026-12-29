# OmniShare · 自托管全能文件分享站
# 基于 Node 22（内置 node:sqlite，无需编译原生模块），以非 root 用户运行
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATA_DIR=/data

WORKDIR /app

# 先装依赖，利用 Docker 层缓存
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# 复制应用代码
COPY server ./server
COPY public ./public
COPY scripts ./scripts
COPY test ./test
COPY package.json README.md LICENSE .env.example ./

# 数据目录（数据库、密钥、文件本体、上传临时分块）
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1));"

CMD ["node", "server/index.js"]
