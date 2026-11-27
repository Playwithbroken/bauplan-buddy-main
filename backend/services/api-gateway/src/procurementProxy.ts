import { createServiceProxy } from './serviceProxy';

export const createProcurementProxy = (target: string) =>
  createServiceProxy(target, '/api/procurement', '/procurement');
