FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV VITE_API_URL=/api
RUN npm run build && chmod -R a+rX dist

FROM nginx:1.28-alpine
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY --from=build /app/dist /usr/share/nginx/html
COPY deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/30-password.sh /docker-entrypoint.d/30-password.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/30-password.sh && chmod +x /docker-entrypoint.d/30-password.sh
