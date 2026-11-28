FROM node:24-bookworm-slim

ENV HOME=/work NODE_ENV=production
COPY execute.sh /opt/trypane/
WORKDIR /work
USER 65532:65532
ENTRYPOINT ["/bin/sh", "/opt/trypane/execute.sh"]
