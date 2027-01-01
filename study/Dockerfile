ARG PYTHON_IMAGE=python:3.13-alpine
FROM ${PYTHON_IMAGE}
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/data PLAN=/my/plan.json PORT=1533
RUN adduser -D -u 1000 app && mkdir /data && chown app /data
WORKDIR /app
COPY server.py news.py cards.py ./
COPY web ./web
RUN chmod -R a+rX /app
USER app
VOLUME /data
EXPOSE 1533
STOPSIGNAL SIGINT
HEALTHCHECK --interval=60s --timeout=5s --start-period=5s CMD python -c "import urllib.request as u;u.build_opener(u.ProxyHandler({})).open('http://127.0.0.1:1533/health',timeout=3)"
CMD ["python", "server.py"]
