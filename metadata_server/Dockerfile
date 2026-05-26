FROM python:3.11-slim

WORKDIR /workspace

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy metadata server code
COPY .env* ./
COPY metadata_server ./metadata_server

EXPOSE 8000

ENV PYTHONPATH=/workspace

CMD ["uvicorn", "metadata_server.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
