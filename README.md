<p align="center">
  <img src="public/favicon.svg" width="96" height="96" alt="Yo Nunca" />
</p>

<h1 align="center">Yo Nunca</h1>

<p align="center">
  Juego web del clásico "Yo nunca he...". Elige listas de preguntas, mézclalas al azar y jugad pasando el móvil.
</p>

---

## 1. Instalación con Docker Compose

Requisitos: [Docker](https://docs.docker.com/get-docker/) y [Docker Compose](https://docs.docker.com/compose/).

Crea un `docker-compose.yml`:

```yaml
services:
  yo-nunca:
    image: ghcr.io/imrsquare/yo-nunca:latest
    container_name: yo-nunca
    restart: unless-stopped
    environment:
      ADMIN_PASSWORD: ${ADMIN_PASSWORD:?Define ADMIN_PASSWORD en el archivo .env}
    ports:
      - "3015:3000"
    volumes:
      - ./data:/app/server/data
```

Junto a él, crea un archivo `.env` con la contraseña de administración:

```bash
ADMIN_PASSWORD=pon-aqui-una-contraseña-larga
```

Y levántalo:

```bash
docker compose up -d
```

## 2. Variables de entorno

| Variable | Obligatoria | Por defecto | Descripción |
|---|---|---|---|
| `ADMIN_PASSWORD` | Sí | — | Contraseña de acceso al panel de administración (`/adm`). Si falta, el servidor no arranca. Se lee en tiempo de ejecución: para cambiarla basta con editarla y hacer `docker compose up -d`, sin reconstruir la imagen; al cambiarla se cierran las sesiones abiertas. |

## 3. Seguridad

- **Sesión de administración**: modificar listas y retos, borrar partidas y ver las estadísticas exige haber entrado en `/adm`. La sesión dura 12 horas.
- **Listas protegidas**: el servidor solo entrega sus preguntas tras comprobar la contraseña, que se guarda como hash (scrypt), nunca en claro. Si la olvidas, pon otra desde el panel.
- **Límite de intentos**: tras 5 contraseñas fallidas en `/adm`, o 10 en una lista, hay que esperar hasta 15 minutos.
- **Contenedor**: el servidor se ejecuta con un usuario sin privilegios (`node`, uid 1000), que pasa a ser el dueño de `./data` al arrancar.

Si la expones a Internet, hazlo siempre por HTTPS, con un proxy inverso o un túnel. Con Cloudflare, el límite de intentos distingue a cada visitante por la cabecera `CF-Connecting-IP`; con otros proxies, todas las visitas comparten el mismo límite.

## 4. Primer acceso

- **Jugar**: abre `http://localhost:3015`.
- **Administrar listas**: abre `http://localhost:3015/adm` e introduce tu `ADMIN_PASSWORD`. Desde ahí puedes crear listas propias, protegerlas con contraseña individual y consultar estadísticas de partidas.

Las listas y estadísticas se guardan en `./data` (base de datos SQLite), que persiste entre reinicios del contenedor.

## 5. Capturas

| Inicio | Elegir listas | Partida |
|---|---|---|
| ![Inicio](img/home.png) | ![Elegir listas](img/setup.png) | ![Partida](img/game.png) |

| Listas (admin) | Estadísticas (admin) | Acerca de (admin) |
|---|---|---|
| ![Listas](img/admin-lists.png) | ![Estadísticas](img/admin-stats.png) | ![Acerca de](img/admin-about.png) |
