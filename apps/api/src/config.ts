import { fileURLToPath } from 'node:url';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} is not set`);
  return value;
}

function databaseSettings(user: string, passwordVariable: string) {
  return {
    host: process.env['DB_HOST'] ?? 'localhost',
    port: Number(process.env['DB_PORT'] ?? 5432),
    database: 'whetstone',
    user,
    password: required(passwordVariable),
  };
}

/** For the migration and user commands only. The running app never has this password. */
export function adminDatabaseSettings() {
  return databaseSettings('whetstone_admin', 'ADMIN_DB_PASSWORD');
}

export function loadConfig() {
  return {
    port: Number(process.env['PORT'] ?? 3000),
    webRoot:
      process.env['WEB_ROOT'] ??
      fileURLToPath(new URL('../../web/dist/web/browser', import.meta.url)),
    database: databaseSettings('whetstone_app', 'APP_DB_PASSWORD'),
    sessionSecret: required('SESSION_SECRET'),
    appOrigins: required('APP_ORIGINS').split(','),
    // Secure unless local development says otherwise.
    cookieSecure: process.env['COOKIE_SECURE'] !== 'false',
    trustProxy: Number(process.env['TRUST_PROXY'] ?? 0),
  };
}
