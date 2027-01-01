ARG PYTHON_IMAGE=python:3.13-slim
FROM ${PYTHON_IMAGE}
ARG PIP_INDEX_URL=https://pypi.org/simple
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 HOME=/tmp SYNC_BASE=/anki
COPY requirements.txt /app/
RUN pip install --no-cache-dir --disable-pip-version-check --root-user-action=ignore --only-binary=:all: --require-hashes -r /app/requirements.txt \
 && useradd -M -u 1000 app && mkdir /anki && chown app /anki
COPY peek.py /app/
RUN chmod -R a+rX /app
USER app
VOLUME /anki
EXPOSE 27701 27702
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD python -c "import urllib.request as u;u.build_opener(u.ProxyHandler({})).open('http://127.0.0.1:27702/health',timeout=4)"
CMD ["python", "/app/peek.py"]
