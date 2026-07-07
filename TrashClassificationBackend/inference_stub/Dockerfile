FROM python:3.11-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .

ENV PYTHONUNBUFFERED=1
ENV STUB_FINE_CLASS_CODE=cardboard
ENV STUB_FINE_CLASS_NAME=纸箱
ENV STUB_CONFIDENCE=0.99

EXPOSE 8002

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8002"]
