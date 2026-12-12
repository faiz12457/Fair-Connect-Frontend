import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL,
  withCredentials: true,
  timeout: 30000,
});

const refreshPath = "/auth/refresh-token";
let refreshRequest = null;

api.interceptors.request.use((config) => {
  if (config.skipAuth || config.url === refreshPath) return config;

  const token = localStorage.getItem("accessToken");
  if (token && !config.headers.has("Authorization")) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

// Both explicit refreshes and concurrent 401s wait for the same cookie rotation.
export function refreshAccessToken() {
  if (refreshRequest) return refreshRequest;

  const previousToken = localStorage.getItem("accessToken");
  refreshRequest = api
    .post(refreshPath)
    .then((response) => {
      const accessToken = response.data?.data?.accessToken;
      if (!accessToken) throw new Error("Missing access token in refresh response.");
      if (localStorage.getItem("accessToken") !== previousToken) {
        throw new Error("The session changed while refreshing.");
      }
      localStorage.setItem("accessToken", accessToken);
      return response;
    })
    .catch((error) => {
      if (error.response?.status === 401 && localStorage.getItem("accessToken") === previousToken) {
        localStorage.removeItem("accessToken");
        if (typeof window !== "undefined" && window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
      }
      throw error;
    })
    .finally(() => {
      refreshRequest = null;
    });

  return refreshRequest;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;
    if (
      error.response?.status !== 401 ||
      !config ||
      config.skipAuth ||
      config.url === refreshPath ||
      config._retry
    ) {
      throw error;
    }

    // Never replay a request under a different signed-in account.
    const token = localStorage.getItem("accessToken");
    if (config.headers.get("Authorization") !== (token ? `Bearer ${token}` : undefined)) {
      throw error;
    }

    config._retry = true;
    const response = await refreshAccessToken();
    config.headers.set("Authorization", `Bearer ${response.data.data.accessToken}`);
    return api(config);
  },
);

export default api;
