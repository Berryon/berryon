# syntax=docker/dockerfile:1
#
# Static Web image.
#
# `apps/web/build/client` is produced by the release job with
# `WEB_ASSET_BASE_URL=https://assets.berryon.ai/web-assets/`; the build writes the routing
# files (`_server.caddy`, `_app-routes.caddy`, `_redirects.caddy`) next to the HTML, so the
# stock Caddy image only has to serve that directory with the generated server block.

FROM caddy:2-alpine

COPY apps/web/build/client/ /usr/share/caddy/
COPY docker/web.Caddyfile /etc/caddy/Caddyfile

EXPOSE 8080
