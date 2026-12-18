FROM node:22-alpine AS frontend
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY shared /app/shared
COPY web/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt .
RUN pip install -r requirements.txt
COPY backend/*.py backend/alembic.ini ./
COPY backend/migrations/ ./migrations/
RUN mkdir -p /app/.mail && chown -R nobody:nogroup /app
USER nobody
COPY --from=frontend /app/web/dist ./portal
CMD ["sh", "-c", "alembic upgrade head && python seed.py && exec uvicorn main:app --host 0.0.0.0 --port ${PORT:-8001}"]
