FROM python:3.11.11-slim

RUN useradd --create-home --shell /bin/bash aeronivara

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY --chown=aeronivara:aeronivara backend ./backend
COPY --chown=aeronivara:aeronivara knowledge_base ./knowledge_base

RUN mkdir -p /app/backend/data/uploads && chown -R aeronivara:aeronivara /app/backend/data

USER aeronivara
WORKDIR /app/backend
EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
