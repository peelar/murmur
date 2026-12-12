FROM node:24-slim AS build
RUN corepack enable
WORKDIR /app
COPY . .
RUN corepack prepare pnpm@11.3.0 --activate \
  && pnpm install --frozen-lockfile --ignore-scripts \
  && pnpm turbo run build --filter=@fonoteka/cli... \
  && pnpm --filter @fonoteka/cli --prod deploy --legacy /deploy

FROM node:24-slim
ENV NODE_ENV=production \
    FONOTEKA_DATA_DIR=/data
WORKDIR /app
COPY --from=build /deploy /app
RUN mkdir /data && chown node:node /data
VOLUME /data
EXPOSE 3000
USER node
ENTRYPOINT ["node", "dist/cli.js"]
CMD ["serve", "--host", "0.0.0.0", "--port", "3000"]
