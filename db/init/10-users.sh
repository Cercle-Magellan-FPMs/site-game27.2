#!/bin/sh
set -eu
# Values are passed via stdin with psql variables, never logged or echoed.
 : "${GAME_MIGRATION_PASSWORD:?Set a private migration password}"
 : "${GAME_APP_PASSWORD:?Set a private application password}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv migration_password GAME_MIGRATION_PASSWORD
\getenv app_password GAME_APP_PASSWORD
CREATE ROLE game_migrate LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'migration_password';
CREATE ROLE game_dev LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
ALTER DATABASE game_dev OWNER TO game_migrate;
ALTER SCHEMA public OWNER TO game_migrate;
REVOKE ALL ON DATABASE game_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE game_dev TO game_dev,game_migrate;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO game_dev;
ALTER DEFAULT PRIVILEGES FOR ROLE game_migrate IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO game_dev;
ALTER DEFAULT PRIVILEGES FOR ROLE game_migrate IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO game_dev;
SQL
