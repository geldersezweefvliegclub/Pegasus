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
COPY --from=builder /app/dist/pegasus/browser /usr/share/nginx/html

EXPOSE 80
