FROM node:20-alpine AS web
WORKDIR /w
COPY frontend/package.json ./
RUN npm install
COPY frontend .
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend .
COPY --from=web /w/dist ./static
RUN useradd -m app && chown -R app /app
USER app
CMD uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}
