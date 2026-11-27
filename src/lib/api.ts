import { apiClient, type ApiRequestOptions } from "@/services/apiClient";

export interface ApiResponse<T> {
  data: T;
  error?: string;
}

type RequestParams = NonNullable<ApiRequestOptions["params"]>;

export const api = {
  get: <T>(endpoint: string, params?: RequestParams) =>
    apiClient.get<T>(endpoint, { params }),

  post: <T>(endpoint: string, data?: unknown) =>
    apiClient.post<T>(endpoint, data),

  put: <T>(endpoint: string, data?: unknown) =>
    apiClient.put<T>(endpoint, data),

  patch: <T>(endpoint: string, data?: unknown) =>
    apiClient.patch<T>(endpoint, data),

  delete: <T = void>(endpoint: string) =>
    apiClient.delete<T>(endpoint),
};

export default api;
