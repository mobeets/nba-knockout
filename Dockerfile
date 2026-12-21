FROM node:24-alpine
WORKDIR /app
RUN apk add --no-cache su-exec
COPY server.js game.js leaderboard.js progress.js ./
COPY public/ ./public/
ENV NODE_ENV=production
EXPOSE 3220
CMD ["sh", "-ec", "mkdir -p /data/scores && chown node:node /data/scores && exec su-exec node:node node server.js"]
