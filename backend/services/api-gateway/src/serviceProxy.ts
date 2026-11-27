import { createProxyMiddleware, fixRequestBody } from 'http-proxy-middleware';

// Keep the production route map and HTTP regression tests on the same paths.
export const serviceProxyRoutes = [
  { service: 'quote', publicPath: '/api/quotes', upstreamPath: '/quotes' },
  { service: 'project', publicPath: '/api/projects', upstreamPath: '/projects' },
  { service: 'procurement', publicPath: '/api/procurement', upstreamPath: '/procurement' },
  { service: 'delivery', publicPath: '/api/delivery', upstreamPath: '/delivery' },
  { service: 'invoice', publicPath: '/api/invoices', upstreamPath: '/invoices' },
  { service: 'notification', publicPath: '/api/notifications', upstreamPath: '/notifications' },
  { service: 'pdf', publicPath: '/api/pdf', upstreamPath: '/generate' },
] as const;

export const createServiceProxy = (target: string, publicPath: string, upstreamPath: string) => createProxyMiddleware({
  target,
  changeOrigin: true,
  pathRewrite: path => path === publicPath || path.startsWith(`${publicPath}/`) || path.startsWith(`${publicPath}?`)
    ? upstreamPath + path.slice(publicPath.length) : path,
  onProxyReq: (proxyReq, req) => {
    // Authentication must run before this proxy. Client identity headers are untrusted.
    for (const header of ['X-User-Id', 'X-User-Email', 'X-Tenant-Id', 'X-Role', 'X-Plan']) {
      proxyReq.removeHeader(header);
    }
    if (req.user) {
      proxyReq.setHeader('X-User-Id', req.user.id);
      proxyReq.setHeader('X-User-Email', req.user.email);
      proxyReq.setHeader('X-Tenant-Id', req.user.tenantId);
      proxyReq.setHeader('X-Role', req.user.role);
      if (req.user.plan) proxyReq.setHeader('X-Plan', req.user.plan);
    }
    // Set all headers before restoring the JSON consumed by express.json().
    // XML/PDF streams have not been parsed and must not be rewritten.
    const hasRequestBody = Number(req.headers['content-length'] ?? 0) > 0 || Boolean(req.headers['transfer-encoding']);
    if (hasRequestBody) fixRequestBody(proxyReq, req);
  },
});
