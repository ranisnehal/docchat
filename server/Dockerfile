FROM node:22-alpine
RUN apk add --no-cache poppler-utils
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/. .
CMD ["npm","start"]
