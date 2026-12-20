# 多阶段构建：先构建前端与 Go 二进制，再产出最小运行镜像。
# 前端产物经 go:embed 打进二进制，运行镜像只需二进制本身。
FROM node:24-bookworm AS web
WORKDIR /src
COPY web/package.json web/pnpm-lock.yaml ./
RUN npm i -g pnpm@12.14.0 && pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm run build

FROM golang:1.26-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=web /src/dist ./web/dist
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /out/reminderweb-go ./cmd/reminderweb-go

FROM debian:bookworm-slim
RUN useradd --system --create-home --home-dir /var/lib/reminderweb-go reminderweb
USER reminderweb
WORKDIR /var/lib/reminderweb-go
COPY --from=build /out/reminderweb-go /usr/local/bin/reminderweb-go
ENV HOST=127.0.0.1 PORT=19240 DB_NAME=reminderweb DB_USER=reminderweb
# 存储一律 MySQL：运行时用 DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD（或 DB_DSN）注入目标库。
EXPOSE 19240
ENTRYPOINT ["/usr/local/bin/reminderweb-go"]
