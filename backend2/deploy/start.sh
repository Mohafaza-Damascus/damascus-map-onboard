#!/bin/sh
set -e
cd /app

mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs
php artisan storage:link --force

php artisan config:cache
php artisan route:cache

php artisan migrate --force

# لأول مرة فقط: حط SEED_ON_START=true ثم احذفه بعد النجاح
if [ "$SEED_ON_START" = "true" ]; then
  php artisan db:seed --force
fi

exec frankenphp run --config /etc/app/Caddyfile --adapter caddyfile
