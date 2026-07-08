/**
 * Utility to safely access environment variables in both Vite and Jest/Node environments.
 * Uses a lazy Vite env reader and process.env fallback for Node/tests.
 */
const readViteEnv = ():
  | Record<string, string | boolean | undefined>
  | undefined => {
  if (typeof import.meta !== "undefined" && import.meta.env) {
    return import.meta.env as Record<string, string | boolean | undefined>;
  }

  return undefined;
};

export function getEnvVar(
  key: string,
  defaultValue?: string,
): string | undefined {
  const viteEnv = readViteEnv();
  if (viteEnv) {
    const value = viteEnv[key];
    if (value !== undefined) {
      return String(value);
    }
  }

  if (typeof process !== "undefined" && process?.env) {
    return process.env[key] ?? defaultValue;
  }

  return defaultValue;
}

export function isDevelopment(): boolean {
  return getEnvVar("MODE") !== "production";
}

export function isProduction(): boolean {
  return getEnvVar("MODE") === "production" || getEnvVar("PROD") === "true";
}

export function isTest(): boolean {
  return getEnvVar("NODE_ENV") === "test" || getEnvVar("MODE") === "test";
}
