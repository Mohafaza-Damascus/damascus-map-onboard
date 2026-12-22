#!/bin/sh
set -e
if [ -z "$DASHBOARD_USER" ] || [ -z "$DASHBOARD_PASSWORD" ]; then
  echo "DASHBOARD_USER and DASHBOARD_PASSWORD are required" >&2
  exit 1
fi
case "$DASHBOARD_USER$DASHBOARD_PASSWORD" in
  *:*) echo "DASHBOARD_USER / DASHBOARD_PASSWORD must not contain ':'" >&2; exit 1 ;;
esac
printf '%s:{PLAIN}%s\n' "$DASHBOARD_USER" "$DASHBOARD_PASSWORD" > /etc/nginx/.htpasswd
chown root:nginx /etc/nginx/.htpasswd
chmod 640 /etc/nginx/.htpasswd
