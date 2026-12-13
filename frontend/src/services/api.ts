import axios from "axios";

export const api = axios.create({
  baseURL: "/api/backend",
  withCredentials: true,
});

api.interceptors.response.use(undefined, (error: unknown) => {
  if (typeof window !== "undefined" && axios.isAxiosError(error) && error.response?.status === 401) {
    window.dispatchEvent(new Event("semapach:session-ended"));
  }
  return Promise.reject(error);
});
