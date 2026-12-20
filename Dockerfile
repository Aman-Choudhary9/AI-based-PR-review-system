FROM scratch AS npmcache
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=from=npmcache,target=/root/.npm/_cacache,rw npm ci --prefer-offline --no-audit
COPY src ./src
COPY index.html vite.config.js ./
RUN npm run build && npm prune --offline --omit=dev --no-audit
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --chown=node:node package.json ./
COPY --chown=node:node server ./server
USER node
EXPOSE 3000
CMD ["npm","start"]
