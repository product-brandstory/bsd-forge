# Forge team studio — runs Next.js + local Cursor agents on one server.
FROM node:22-bookworm

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data/forge-projects

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

ENV NODE_ENV=production
ENV FORGE_HOSTED=1
ENV FORGE_DATA_DIR=/data
ENV FORGE_PROJECTS_DIR=/data/forge-projects
ENV FORGE_SKILLS_DIR=/app/skills
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

EXPOSE 3000
VOLUME ["/data"]

CMD ["npm", "run", "start", "--", "-H", "0.0.0.0", "-p", "3000"]
