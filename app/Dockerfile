FROM node:24-alpine

# Installs security updates that came out after this Node image was made.
RUN apk upgrade --no-cache

WORKDIR /app
ENV NODE_ENV=production

# The packages change rarely, so they get their own step, and Docker reuses it.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js ./
COPY certs ./certs
COPY src ./src
COPY public ./public

# Without this line, our code would run as the container's administrator.
USER node

EXPOSE 3000
CMD ["node", "server.js"]
