#!/bin/sh
# Arranca como root solo para ajustar el dueño del volumen de datos (los
# volúmenes creados por versiones anteriores son de root) y después cede los
# privilegios: el servidor se ejecuta siempre como el usuario "node".
set -e

DATA_DIR=/app/server/data

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  find "$DATA_DIR" \( ! -user node -o ! -group node \) -exec chown -h node:node {} + ||
    echo "Aviso: no se pudo cambiar el dueño de $DATA_DIR; comprueba los permisos del volumen." >&2
  exec su-exec node "$@"
fi

# Si el contenedor ya se lanza con otro usuario (--user), no hay nada que ceder.
exec "$@"
