import type { ApiResponse } from '@/types/calendar';
import { apiClient as modernApiClient, ApiError as ModernApiError } from '@/services/apiClient';

type LegacyParams = Record<string, string>;

class ApiError extends Error {
  public code: string;
  public details?: unknown;

  constructor({ message, code, details }: { message: string; code: string; details?: unknown }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}

class LegacyApiClientAdapter {
  public readonly baseURL = modernApiClient.baseUrl;

  private async wrap<T>(request: Promise<T>): Promise<ApiResponse<T>> {
    try {
      const data = await request;
      return {
        success: true,
        data,
      };
    } catch (error) {
      if (error instanceof ModernApiError) {
        throw new ApiError({
          message: error.message,
          code: error.code,
          details: error.details,
        });
      }

      throw new ApiError({
        message: error instanceof Error ? error.message : 'Network error occurred',
        code: 'NETWORK_ERROR',
        details: error,
      });
    }
  }

  async get<T>(endpoint: string, params?: LegacyParams): Promise<ApiResponse<T>> {
    return this.wrap(modernApiClient.get<T>(endpoint, { params }));
  }

  async post<T>(endpoint: string, data?: unknown): Promise<ApiResponse<T>> {
    return this.wrap(modernApiClient.post<T>(endpoint, data));
  }

  async put<T>(endpoint: string, data?: unknown): Promise<ApiResponse<T>> {
    return this.wrap(modernApiClient.put<T>(endpoint, data));
  }

  async patch<T>(endpoint: string, data?: unknown): Promise<ApiResponse<T>> {
    return this.wrap(modernApiClient.patch<T>(endpoint, data));
  }

  async delete<T>(endpoint: string): Promise<ApiResponse<T>> {
    return this.wrap(modernApiClient.delete<T>(endpoint));
  }
}

const apiClient = new LegacyApiClientAdapter();

export { apiClient, ApiError };
export default apiClient;
