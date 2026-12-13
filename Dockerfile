FROM node:24-alpine

RUN apk add --no-cache curl
WORKDIR /app
COPY . .
ENV NODE_ENV=production
CMD ["node", "server.mjs"]
