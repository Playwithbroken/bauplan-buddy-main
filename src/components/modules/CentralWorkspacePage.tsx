import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { getEnvVar } from '@/utils/env';

// Explicit compatibility boundary. Never mount these API workspaces in local mode.
const pages = {
  quotes: lazy(() => import('@/pages/Quotes')),
  projects: lazy(() => import('@/pages/Projects')),
};

export default function CentralWorkspacePage({ page }: { page: keyof typeof pages }) {
  if (getEnvVar('VITE_USE_API', 'false') !== 'true' || !Object.prototype.hasOwnProperty.call(pages, page)) {
    return <Navigate to="/dashboard" replace />;
  }
  const Page = pages[page];
  return (
    <ProtectedRoute>
      <Suspense fallback={<div role="status" className="min-h-56 p-8 text-sm text-muted-foreground">Zentraler Arbeitsbereich wird geladen …</div>}>
        <Page />
      </Suspense>
    </ProtectedRoute>
  );
}
