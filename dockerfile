FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY . .

RUN npm run build

FROM node:22-alpine AS production

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY --from=build /app/dist/products-ui ./dist/products-ui

EXPOSE 4000

CMD ["node", "dist/products-ui/server/server.mjs"]
