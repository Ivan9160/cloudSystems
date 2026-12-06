const API_URL = import.meta.env.VITE_API_URL ?? "https://localhost:3000/api";

export function setAccessToken(token: string | null) {
  if (token) {
    localStorage.setItem("cloudsync_access_token", token);
  } else {
    localStorage.removeItem("cloudsync_access_token");
  }
}

export function getAccessToken() {
  return localStorage.getItem("cloudsync_access_token");
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const token = getAccessToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status === 401) {
      setAccessToken(null);
      localStorage.removeItem("cloudsync_user");
      window.dispatchEvent(new Event("cloudsync:unauthorized"));
    }
    const message = Array.isArray(data?.message) ? data.message.join(", ") : data?.message;
    throw new Error(message || `Request failed with status ${response.status}`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}
