FROM python:3.11-slim

WORKDIR /workspace

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy storage node code
COPY storage_node ./storage_node

EXPOSE 8001

ENV PYTHONPATH=/workspace

CMD ["uvicorn", "storage_node.app.main:app", "--host", "0.0.0.0", "--port", "8001"]
