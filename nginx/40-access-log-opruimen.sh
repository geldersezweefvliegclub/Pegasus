#!/bin/sh
# Ruimt iedere nacht om 03:00 de access log bestanden op die ouder zijn dan ACCESS_LOG_DAGEN_BEWAREN (default 31) dagen.
# Draait via /docker-entrypoint.d (als root) bij het starten van de nginx container en start daar crond voor.
set -e

# De nginx workers (gebruiker nginx) schrijven de bestanden; een gekoppeld volume is vaak van root
mkdir -p /var/log/nginx/access
chown nginx:nginx /var/log/nginx/access

DAGEN="${ACCESS_LOG_DAGEN_BEWAREN:-31}"
echo "0 3 * * * find /var/log/nginx/access -name 'access-*.log' -mtime +${DAGEN} -delete" > /etc/crontabs/root
crond -b -l 8
echo "$0: access log in /var/log/nginx/access, bestanden ouder dan ${DAGEN} dagen worden iedere nacht verwijderd"
