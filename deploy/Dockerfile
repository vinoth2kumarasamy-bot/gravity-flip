FROM node:22-slim
WORKDIR /app
COPY index.html manifest.json sw.js icon-192.png icon-512.png ./
COPY server/package.json server/package-lock.json ./server/
RUN cd server && npm ci --omit=dev --ignore-scripts
COPY server/src ./server/src
COPY server/public ./server/public
COPY server/migrations ./server/migrations
COPY server/scripts ./server/scripts
USER node
WORKDIR /app/server
EXPOSE 8080
CMD ["node", "src/main.js"]
