FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY run.py ./
COPY app app
COPY web web
COPY site_templates site_templates
ENV HOST=0.0.0.0 PORT=8000 DEVFOLIO_DATA=/data PYTHONUNBUFFERED=1
VOLUME /data
EXPOSE 8000
CMD ["python", "run.py"]
