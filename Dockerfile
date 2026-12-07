FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tini && rm -rf /var/lib/apt/lists/* \
    && npm install --prefix /opt/dkg --no-audit --no-fund @origintrail-official/dkg@10.1.3
WORKDIR /app
COPY LICENSE ./LICENSE
COPY --chown=node:node src ./src
COPY --chown=node:node fixtures ./fixtures
COPY --chown=node:node ops ./ops
USER node
EXPOSE 8787
ENTRYPOINT ["/usr/bin/tini","--","/app/ops/start-demo.sh"]
