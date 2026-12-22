# PDF-Dienst für CollabHub (siehe README.md)
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
RUN apk add --no-cache chromium font-noto font-noto-emoji font-noto-math ttf-liberation
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.js ./
ENV NODE_ENV=production PORT=7406 CHROMIUM_PATH=/usr/bin/chromium HOME=/tmp
USER node
EXPOSE 7406
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:7406/healthz || exit 1
CMD ["node", "server.js"]
