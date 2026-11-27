export type DocumentOrientation = 'portrait' | 'landscape';

export const readDefaultDocumentOrientation = (): DocumentOrientation => {
  try {
    const value = JSON.parse(localStorage.getItem('bauplan_beta_print_settings') || '{}') as { orientation?: unknown };
    return value.orientation === 'landscape' ? 'landscape' : 'portrait';
  } catch {
    return 'portrait';
  }
};
