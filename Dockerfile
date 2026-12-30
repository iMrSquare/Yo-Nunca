# ---- Etapa de build: instala devDependencies y genera dist/ ----
FROM node:26.15.1-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Etapa de producción: solo lo necesario para servir la app ----
FROM node:26.15.1-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# su-exec permite al entrypoint pasar de root al usuario "node".
RUN apk add --no-cache su-exec

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY server ./server
COPY --chmod=755 docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

EXPOSE 3000

# ADMIN_PASSWORD se pasa en tiempo de ejecución (ver docker-compose.yml),
# no en el build: cada despliegue puede tener la suya sin reconstruir la imagen.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/lists').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "server/index.js"]
