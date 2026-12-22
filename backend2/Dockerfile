# يُبنى من جذر الريبو (بدون Root Directory) لأنه يحتاج ملفات من brouter/ و frontend/
# RAILWAY_DOCKERFILE_PATH=backend2/Dockerfile
FROM dunglas/frankenphp:php8.4-bookworm

# psql ضروري لـ RoutingGraphSeeder
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client unzip git \
 && rm -rf /var/lib/apt/lists/* \
 && install-php-extensions pdo_pgsql intl opcache zip pcntl

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY backend2/composer.json backend2/composer.lock ./
RUN COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --no-interaction --no-scripts --no-autoloader

COPY backend2/ ./
COPY backend2/deploy/php.ini /usr/local/etc/php/conf.d/zz-app.ini
COPY backend2/deploy/Caddyfile /etc/app/Caddyfile
COPY backend2/deploy/start.sh /usr/local/bin/start.sh

COPY brouter/damascus_2026.mbtiles /data/damascus_2026.mbtiles
COPY ["frontend/public/fonts/Klokantech Noto Sans Regular/", "/data/fonts/Klokantech Noto Sans Regular/"]

RUN rm -f .env \
 && sed -i 's/\r$//' /usr/local/bin/start.sh \
 && chmod +x /usr/local/bin/start.sh \
 && mkdir -p bootstrap/cache storage/logs storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views \
 && COMPOSER_ALLOW_SUPERUSER=1 composer dump-autoload --no-dev --optimize

ENV MBTILES_PATH=/data/damascus_2026.mbtiles \
    MAP_FONTS_PATH=/data/fonts \
    PGSQL_PSQL_PATH=psql

EXPOSE 8080
CMD ["/usr/local/bin/start.sh"]
