#!/bin/sh
# Runs once, when the database volume is first created. Permissions come from migrations.
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v app_password="$APP_DB_PASSWORD" <<'SQL'
CREATE ROLE whetstone_app LOGIN PASSWORD :'app_password';
SQL
