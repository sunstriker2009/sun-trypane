FROM python:3.14.2-slim-bookworm

ENV HOME=/work PYTHONIOENCODING=utf-8 PYTHONUNBUFFERED=1
COPY execute.sh /opt/trypane/
WORKDIR /work
USER 65532:65532
ENTRYPOINT ["/bin/sh", "/opt/trypane/execute.sh"]
