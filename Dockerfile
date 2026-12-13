# Pegasus als docker image: de Angular app bouwen en met nginx serveren.
#
# De configuratie zit niet in het image: koppel pegasus.config.json met een volume aan
#   /usr/share/nginx/html/assets/pegasus.config.json
# (zie README). Zonder volume gebruikt Pegasus de standaard uit src/assets (localhost).

# Bouwen op het platform van de build machine: de uitvoer is platform-onafhankelijk (html, js, css),
# zo hoeft de arm64 variant niet langzaam via QEMU gebouwd te worden
FROM --platform=$BUILDPLATFORM node:24-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build


FROM nginx:stable-alpine AS runtime

COPY nginx/conf.d/default.conf /etc/nginx/conf.d/default.conf
COPY --chmod=755 nginx/40-access-log-opruimen.sh /docker-entrypoint.d/40-access-log-opruimen.sh

# Access log per dag, zie default.conf. Koppel deze directory aan een volume om de bestanden te bewaren.
# De nginx workers draaien als gebruiker nginx en maken de bestanden aan, dus die moet hier kunnen schrijven
RUN mkdir -p /var/log/nginx/access && chown nginx:nginx /var/log/nginx/access
COPY --from=builder /app/dist/pegasus/browser /usr/share/nginx/html

# Docker healthcheck op GET /Health (zie nginx/conf.d/default.conf)
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://localhost/Health || exit 1

EXPOSE 80
