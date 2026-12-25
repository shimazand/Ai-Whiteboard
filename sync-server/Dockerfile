FROM node:24-alpine
WORKDIR /app
COPY sync-server/package*.json ./
RUN npm ci --omit=dev
COPY sync-server/*.mjs ./
USER node
CMD ["node","server.mjs"]
