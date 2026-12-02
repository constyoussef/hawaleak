#!/bin/bash

# One-time Let's Encrypt setup for the hawaleak production stack.
# EDIT the domains list below to your real domains before running, then:
#   chmod +x init-letsencrypt.sh && ./init-letsencrypt.sh
# Set staging=1 while testing to avoid hitting Let's Encrypt rate limits.
# Only for a server dedicated to Hawaleak: nginx and certbot live in the
# compose "proxy" profile. On a shared server, use the host's reverse proxy.

export COMPOSE_PROFILES=proxy

if ! [ -x "$(command -v docker)" ]; then
  echo 'Error: docker is not installed.' >&2
  exit 1
fi

# Comma-join a domain and its www alias; one entry per certificate.
domains=(hawaleak.example,www.hawaleak.example app.hawaleak.example admin.hawaleak.example api.hawaleak.example)
rsa_key_size=4096
data_path="./certbot"
email="" # Set your email here (recommended for renewal notices)
staging=0 # Set to 1 if you're testing to avoid hitting request limits

# Select appropriate email arg
email_arg="--register-unsafely-without-email"
if [ -n "$email" ]; then email_arg="--email $email --no-eff-email"; fi

# Enable staging mode if needed
staging_arg=""
if [ $staging -ne 0 ]; then staging_arg="--staging"; fi

if [ ! -s "$data_path/conf/options-ssl-nginx.conf" ]; then
  echo "### Downloading recommended TLS parameters ..."
  mkdir -p "$data_path/conf"
  # `curl -f` makes the command fail loudly on HTTP errors instead of
  # silently writing an empty/404 body that nginx can't parse.
  if ! curl -fsSL https://raw.githubusercontent.com/certbot/certbot/main/certbot/src/certbot/_internal/plugins/nginx/tls_configs/options-ssl-nginx.conf -o "$data_path/conf/options-ssl-nginx.conf"; then
    echo "ERROR: failed to download options-ssl-nginx.conf -- aborting rather than risk writing a broken file nginx can't parse." >&2
    exit 1
  fi
  echo
fi

if [ ! -s "$data_path/conf/ssl-dhparams.pem" ]; then
  echo "### Generating ssl-dhparams.pem locally ..."
  # Certbot no longer ships this file for download; generate it via the
  # certbot container's openssl, which is already part of this stack.
  mkdir -p "$data_path/conf"
  docker compose run --rm --entrypoint "openssl dhparam -out /etc/letsencrypt/ssl-dhparams.pem 2048" certbot
  echo
fi

domains_to_request=()
for domain in "${domains[@]}"; do
  dir_name=$(echo "$domain" | cut -d',' -f1)
  if [ -d "$data_path/conf/live/$dir_name" ]; then
    read -p "Existing data found for $dir_name. Continue and replace existing certificate? (y/N) " decision
    if [ "$decision" != "Y" ] && [ "$decision" != "y" ]; then
      echo "Skipping certificate request for $domain (retaining existing certificate)."
      continue
    fi
  fi
  domains_to_request+=("$domain")
done

# If no domains to request, we just make sure Nginx is running and exit
if [ ${#domains_to_request[@]} -eq 0 ]; then
  echo "No new certificates to request. Starting/ensuring nginx is running..."
  docker compose up --force-recreate -d nginx
  exit 0
fi

for domain in "${domains_to_request[@]}"; do
  dir_name=$(echo "$domain" | cut -d',' -f1)
  echo "### Creating dummy certificate for $dir_name ($domain) ..."
  path="/etc/letsencrypt/live/$dir_name"
  mkdir -p "$data_path/conf/live/$dir_name"
  docker compose run --rm --entrypoint "\
    openssl req -x509 -nodes -newkey rsa:$rsa_key_size -days 1 \
      -keyout '$path/privkey.pem' \
      -out '$path/fullchain.pem' \
      -subj '/CN=localhost'" certbot
  echo
done

echo "### Starting nginx ..."
docker compose up --force-recreate -d nginx
echo

for domain in "${domains_to_request[@]}"; do
  dir_name=$(echo "$domain" | cut -d',' -f1)
  echo "### Deleting dummy certificate for $dir_name ..."
  # `docker compose run --entrypoint "cmd1 && cmd2"` does NOT invoke a
  # shell -- it whitespace-splits the string into a single exec's argv, so
  # `&&` chaining silently no-ops. `rm` takes multiple paths in one call.
  docker compose run --rm --entrypoint "rm -Rf /etc/letsencrypt/live/$dir_name /etc/letsencrypt/archive/$dir_name /etc/letsencrypt/renewal/$dir_name.conf" certbot
  echo

  echo "### Requesting Let's Encrypt certificate for $domain ..."
  docker compose run --rm --entrypoint "\
    certbot certonly --webroot -w /var/www/certbot \
      $staging_arg \
      $email_arg \
      -d $domain \
      --rsa-key-size $rsa_key_size \
      --agree-tos \
      --force-renewal" certbot
  echo
done

echo "### Reloading nginx ..."
docker compose exec nginx nginx -s reload

echo "### Done! SSL certificate setup complete."
