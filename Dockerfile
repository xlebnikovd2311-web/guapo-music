FROM node:24-alpine

RUN apk add --no-cache curl ffmpeg python3 py3-pip \
    && python3 -m pip install --break-system-packages --no-cache-dir 'yt-dlp[default]'
WORKDIR /app
COPY . .
ENV NODE_ENV=production
CMD ["node", "server.mjs"]
