# --- Compilación del bundle estático con Vite. ---
FROM node:24.22.1-alpine3.24 AS build
WORKDIR /src
COPY package.json package-lock.json ./
# npm ci instala exactamente lo del lockfile. --ignore-scripts: ningún paquete ejecuta código
# arbitrario al instalarse (vector clásico de ataque a la cadena de suministro).
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build

# --- Servido con nginx sin privilegios de root (escucha en 8080). ---
FROM nginxinc/nginx-unprivileged:1.30.6-alpine3.24
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /src/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
