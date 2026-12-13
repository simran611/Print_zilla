FROM node:22-alpine

WORKDIR /app

# OpenSSL is required by Prisma query engine on Alpine Linux
RUN apk add --no-cache openssl

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci

COPY tsconfig.json ./
COPY src ./src/
COPY scripts ./scripts/

RUN npx prisma generate && npm run build

RUN mkdir -p storage/images storage/product-models storage/custom-models

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
