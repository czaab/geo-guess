# Wersja web Podchodów do hostingu na Railway (lub dowolnym hostingu kontenerów).
# Etap 1: statyczny eksport Expo. Etap 2: Caddy serwuje dist/ z wymaganymi nagłówkami.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV EXPO_NO_TELEMETRY=1
# Pusta wartość = strona w katalogu głównym domeny (np. https://podchody.up.railway.app/).
ARG PODCHODY_BASE_URL=
ENV PODCHODY_BASE_URL=${PODCHODY_BASE_URL}
RUN npx expo export --platform web

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
# Railway podaje port w zmiennej PORT; lokalnie domyślnie 8080.
ENV PORT=8080
EXPOSE 8080
