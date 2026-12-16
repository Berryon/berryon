# Run Berryon on one computer

The [quick start](../README.md#run-locally-with-docker) builds the app from source. You need Git, a POSIX shell and a running Docker engine with the Compose v2 plugin (2.20 or newer). On Windows, use a WSL 2 Linux shell with Docker Desktop integration and clone into the Linux filesystem. The containers supply Node.js, pnpm, FFmpeg and the database. No GPU or model key is needed to edit a canvas or export your own clips.

The first build downloads images, system packages, fonts and JavaScript dependencies. Allow several minutes and several GB of free disk space. For a small machine, try allocating 6–8 GB of memory to Docker or build one service at a time. These are starting suggestions, not minimum hardware requirements.

## First run

From the repository root, run the following command.

```sh
sh scripts/setup-selfhost.sh
```

The script creates a private `.env.selfhost` with four independent random secrets. It leaves an existing file untouched. It builds the web app, API and worker, starts PostgreSQL and RustFS, and waits for startup. If an image download fails, check Docker's network access and rerun the same command. Completed build layers can be reused.

1. Open [localhost:8080/login](http://localhost:8080/login) in desktop Chrome or Edge. Use the hostname and port printed by the script if you changed the port.
2. Enter an email address to identify your local account. Request a code. The default local stack sends no email.
3. Run the following command and find the latest line marked `[SELF-HOST AUTH]` for your address. Enter the six digits after `otp=`. Anyone with log access can read these codes. Keep the logs private.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost logs --tail 60 api
```

4. Choose **Video → Templates** to open a starter on an empty installation, or **New → Video** for a blank canvas. Follow [Make a first video](node-flow/quickstart.md) to try an export without paying a model provider.

## What runs locally

| Service | Purpose | Default host access |
| --- | --- | --- |
| web | Caddy serves the app and forwards API and media requests | localhost:8080 |
| api | Authentication, project saves, media access and schema migrations | localhost:3100 |
| worker | Processes submitted generation jobs | Internal |
| postgres | Accounts, encrypted credentials, projects and task state | Internal |
| s3 | RustFS object storage for uploads and generated files | localhost:9000 |

The supplied Compose file binds host ports to IPv4 loopback. Keep this configuration local. Do not share it through a tunnel or expose the log-based login or storage service to the internet. A shared deployment needs real email delivery, HTTPS, private storage access controls and an appropriate authentication configuration. Keep `DEV_MOCK_SESSION=false`.

## Configure before startup

```sh
sh scripts/setup-selfhost.sh --init-only
```

Edit `.env.selfhost`, then run the usual setup command. Change `BERRYON_WEB_PORT`, `BERRYON_API_PORT` or `BERRYON_S3_PORT` to resolve conflicts. The generated browser, login and media URLs follow the web port. If upgrading from an older file with literal URLs, update `BETTER_AUTH_URL`, `FRONTEND_URL`, `S3_PRESIGN_ENDPOINT` and `S3_PUBLIC_URL` together. Keep the final `/media` on the public URL. Mixing localhost and 127.0.0.1 can break login or signed uploads.

Add personal keys in **Settings → API Keys (BYOK)**. For instance-wide defaults, fill the relevant fields in `.env.selfhost` and run setup again. Match each key to its base URL and model. The example OpenAI-compatible base URL points to DeepSeek. A container's localhost refers to that container. Use a service address reachable from Docker for a local provider.

- Text tools and the Design Agent use a compatible language model. Flow Agent is disabled.
- Image and video generation need an appropriate provider such as APIMart or fal.ai. Some providers require a reachable URL to fetch reference files. A public provider cannot fetch a URL on your laptop's localhost. Use a supported upload path or a configured storage endpoint with scoped access.
- A self-hosted run has no Berryon balance charge. Providers may bill for text, media and voice generation. Inputs needed to fulfill a request leave your computer when you use an external provider.

## Stop, restart and upgrade

Run these commands in a shell without unrelated environment overrides. The setup script clears matching exported configuration names before starting Compose. Direct Compose commands prefer your shell variables.

```sh
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost ps
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost stop
docker compose -f docker-compose.selfhost.yml --env-file .env.selfhost start
```

Keep the same directory or Compose project name so Docker reuses the original volumes. Back up the database, media volume and private configuration together before upgrading. Losing `BYOK_ENCRYPTION_KEY` can make saved keys unreadable. Changing only the database password in the file will not update a database that already exists. Avoid volume deletion commands unless you intend to erase all local data.

Let active jobs finish, stop the old stack, update the checkout and rerun setup. The API runs migrations before accepting requests. Do not mix old and new generation workers on one queue.

## Troubleshooting

- **Startup stalls during a download.** Check access to Docker Hub, Debian mirrors and the npm registry from Docker. When memory is tight, try `COMPOSE_PARALLEL_LIMIT=1 sh scripts/setup-selfhost.sh`.
- **Cannot find the code.** Request it once more, then read the API logs for that address. The code is time-limited. Avoid sharing a screenshot of the logs.
- **Configuration contains placeholders.** If you copied the example by hand and have never initialized data, move the unused copy aside and run the script. For an existing installation recover the original secrets from backup.
- **Jobs do not start.** Check the worker logs and provider configuration. Inspect only the relevant service logs and redact credentials, email addresses and media URLs before filing a report.
- **The browser cannot export MP4.** Try a short clip in current desktop Chrome or Edge. Browser codec availability and memory affect export. See the [video guide](node-flow/quickstart.md).
