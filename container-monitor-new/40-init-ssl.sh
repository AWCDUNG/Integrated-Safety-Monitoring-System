#!/bin/sh
set -e

CERT_DIR="/etc/nginx/certs"
FALLBACK_DIR="/etc/nginx/fallback-certs"

mkdir -p "$CERT_DIR" /var/www/certbot

if [ -s "$CERT_DIR/fullchain.pem" ] && [ -s "$CERT_DIR/privkey.pem" ]; then
  echo "[TLS] Found custom SSL/TLS certificates in $CERT_DIR — enabling production HTTPS :443"
else
  echo "[TLS] No custom certs mounted in $CERT_DIR — installing fallback X.509v3 certificate for HTTPS :443"
  cp "$FALLBACK_DIR/fullchain.pem" "$CERT_DIR/fullchain.pem"
  cp "$FALLBACK_DIR/privkey.pem" "$CERT_DIR/privkey.pem"
  chmod 600 "$CERT_DIR/privkey.pem"
fi
