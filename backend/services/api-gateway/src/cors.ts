const defaultOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:43877',
];

export const allowedGatewayOrigins = (environment: NodeJS.ProcessEnv = process.env) => {
  const configured = environment.CORS_ORIGINS || environment.CORS_ORIGIN;
  return (configured ? configured.split(',') : defaultOrigins)
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
};

export const gatewayCorsOrigin = (environment: NodeJS.ProcessEnv = process.env) => {
  const allowed = new Set(allowedGatewayOrigins(environment));
  return (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
    if (!origin || allowed.has(origin.replace(/\/$/, ''))) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin is not allowed by the pilot gateway.'));
  };
};
