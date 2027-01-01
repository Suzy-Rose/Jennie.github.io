ARG PYTHON_IMAGE=python:3.13-alpine
FROM ${PYTHON_IMAGE}
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/data PLAN=/my/plan.json PORT=8090
RUN adduser -D -u 1000 app && mkdir /data && chown app /data
WORKDIR /app
COPY server.py ./
COPY web ./web
RUN chmod -R a+rX /app
USER app
VOLUME /data
EXPOSE 8090
STOPSIGNAL SIGINT
HEALTHCHECK --interval=60s --timeout=5s --start-period=5s CMD python -c "import urllib.request as u;u.urlopen('http://127.0.0.1:8090/health',timeout=3)"
CMD ["python", "server.py"]
