# InnoSchool Einsatzplanung – ein Container mit PocketBase, API-Hooks und der Single-File-Oberfläche
FROM alpine:3.20

ARG PB_VERSION=0.40.6
ARG TARGETARCH=amd64

RUN apk add --no-cache ca-certificates tzdata unzip wget \
 && cd /tmp \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" \
 && wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/checksums.txt" \
 && grep "pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" checksums.txt | sha256sum -c - \
 && mkdir -p /pb \
 && unzip -q "pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip" pocketbase -d /pb \
 && rm -f /tmp/*.zip /tmp/checksums.txt \
 && chmod +x /pb/pocketbase

COPY server/pb_hooks /pb/pb_hooks
COPY server/pb_migrations /pb/pb_migrations
COPY server/pb_public /pb/pb_public
COPY docker/entrypoint.sh /pb/entrypoint.sh

ENV TZ=Europe/Vienna
WORKDIR /pb
VOLUME /pb/pb_data
EXPOSE 8090 80 443

HEALTHCHECK --interval=60s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${HEALTH_PORT:-8090}/api/health" || wget -q -O /dev/null "http://127.0.0.1:80/api/health" || exit 1

ENTRYPOINT ["/bin/sh", "/pb/entrypoint.sh"]
