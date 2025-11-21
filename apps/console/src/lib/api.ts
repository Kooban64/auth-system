import { useKeycloak } from '@/providers/KeycloakProvider';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api';

class ApiClient {
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
  }

  private async getAuthHeaders(): Promise<HeadersInit> {
    // This would be called from a React component to get the token
    // For now, return empty headers
    return {
      'Content-Type': 'application/json',
    };
  }

  async get<T>(endpoint: string): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async post<T>(endpoint: string, data: any): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async put<T>(endpoint: string, data: any): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async delete<T>(endpoint: string): Promise<T> {
    const headers = await this.getAuthHeaders();
    const response = await fetch(`${this.baseURL}${endpoint}`, {
      method: 'DELETE',
      headers,
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }
}

export const apiClient = new ApiClient(API_BASE_URL);

// API endpoints (placeholder - would be generated from OpenAPI spec)
export const api = {
  tenants: {
    list: () => apiClient.get('/tenants'),
    create: (data: any) => apiClient.post('/tenants', data),
    update: (id: string, data: any) => apiClient.put(`/tenants/${id}`, data),
    delete: (id: string) => apiClient.delete(`/tenants/${id}`),
  },
  workflows: {
    list: () => apiClient.get('/workflows'),
    get: (id: string) => apiClient.get(`/workflows/${id}`),
  },
  audit: {
    list: (params?: any) => apiClient.get(`/audit${params ? `?${new URLSearchParams(params)}` : ''}`),
  },
  devices: {
    list: () => apiClient.get('/devices'),
    revoke: (id: string) => apiClient.post(`/devices/${id}/revoke`, {}),
  },
};