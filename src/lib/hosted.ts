/**
 * Hosted / server deployment helpers.
 * When FORGE_HOSTED=1 (or credentials are set),
 * Forge runs as a shareable team studio on one server.
 */

export function accessUsername() {
  return process.env.FORGE_ACCESS_USERNAME?.trim() || "admin";
}

export function accessPassword() {
  return process.env.FORGE_ACCESS_PASSWORD?.trim() || "";
}

export function accessCredentialsConfigured() {
  return Boolean(accessPassword());
}

export function isHosted() {
  if (process.env.FORGE_HOSTED === "1" || process.env.FORGE_HOSTED === "true") {
    return true;
  }
  if (accessCredentialsConfigured()) {
    return true;
  }
  return false;
}

/** @deprecated use accessCredentialsConfigured */
export function accessPasswordConfigured() {
  return accessCredentialsConfigured();
}

export function sessionSecret() {
  return (
    process.env.FORGE_SESSION_SECRET?.trim() ||
    process.env.FORGE_ACCESS_PASSWORD?.trim() ||
    "forge-dev-insecure-secret"
  );
}

/** Default projects root on a server when Desktop path is not set. */
export function defaultHostedProjectsDir(cwd = process.cwd()) {
  return `${cwd}/data/forge-projects`;
}
