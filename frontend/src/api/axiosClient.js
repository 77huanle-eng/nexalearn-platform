import axios from 'axios';
import { deepFixUtf8 } from '../utils/utf8Fixer';

export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Attach JWT Bearer Token
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Mutex Token Refresh Queue
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response Interceptor: Auto UTF-8 Mojibake Repair & Handle 401 Mutex Refresh
axiosClient.interceptors.response.use(
  (response) => {
    if (response?.data && response.config?.responseType !== 'blob') {
      response.data = deepFixUtf8(response.data);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 Unauthorized
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      const refreshToken = localStorage.getItem('refresh_token');
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refresh_token: refreshToken,
          });
          const { access_token, refresh_token: rotatedRefreshToken } = res.data;
          localStorage.setItem('access_token', access_token);
          if (rotatedRefreshToken) {
            localStorage.setItem('refresh_token', rotatedRefreshToken);
          }
          axiosClient.defaults.headers.common.Authorization = `Bearer ${access_token}`;
          processQueue(null, access_token);
          return axiosClient(originalRequest);
        } catch (refreshErr) {
          processQueue(refreshErr, null);
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          return Promise.reject(refreshErr);
        } finally {
          isRefreshing = false;
        }
      } else {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ==================== 1. FASTAPI ERROR PARSER ====================
/**
 * Parses API response errors into human-readable messages.
 * Handles both string details: { detail: "Invalid password" }
 * and Pydantic validation error lists: { detail: [{ loc: ["body", "email"], msg: "Invalid email" }] }
 */
export function parseFastAPIError(error) {
  if (!error) return 'Đã xảy ra lỗi không xác định.';
  if (error.response?.data) {
    const data = error.response.data;
    if (typeof data.detail === 'string') {
      const lower = data.detail.toLowerCase();
      if (lower.includes('not authenticated')) {
        return 'Vui lòng đăng nhập để thực hiện chức năng này.';
      }
      return data.detail;
    }
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((err) => `${err.loc?.slice(1).join('.') || 'Trường dữ liệu'}: ${err.msg}`)
        .join('; ');
    }
    if (data.message) {
      return data.message;
    }
  }
  if (error.response?.status === 500) {
    return 'Máy chủ đang xử lý yêu cầu hoặc gặp sự cố tạm thời. Vui lòng thử lại sau.';
  }
  if (error.response?.status === 401) {
    return 'Phiên làm việc đã kết thúc. Vui lòng đăng nhập lại.';
  }
  if (error.response?.status === 403) {
    return 'Bạn không có quyền truy cập vào nội dung này.';
  }
  if (error.response?.status === 404) {
    return 'Không tìm thấy dữ liệu yêu cầu.';
  }
  if (error.message) {
    if (error.message.includes('Network Error')) {
      return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại đường truyền mạng.';
    }
    if (error.message.toLowerCase().includes('timeout')) {
      return 'Yêu cầu mất nhiều thời gian hơn dự kiến. Vui lòng thử lại.';
    }
    if (error.message.includes('status code 500')) {
      return 'Máy chủ đang xử lý yêu cầu hoặc gặp sự cố tạm thời. Vui lòng thử lại sau.';
    }
    return error.message;
  }
  return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại kết nối mạng.';
}

// ==================== 2. BINARY BLOB DOWNLOAD HELPER ====================
/**
 * Downloads binary files (PDF Certificates, docx Reports, CSV) from FastAPI
 * using authenticated streaming/blob response.
 */
export async function downloadBlob(url, filename = 'document.pdf') {
  const token = localStorage.getItem('access_token');
  const res = await axiosClient.get(url, {
    responseType: 'blob',
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  const blob = new Blob([res.data]);
  const downloadUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(downloadUrl);
}

// ==================== 3. DATA NORMALIZER ====================
export function normalizeData(response) {
  if (!response) return null;
  const raw = response.data !== undefined ? response.data : response;

  if (Array.isArray(raw)) {
    return raw.map(mapEntityFields);
  }

  if (raw && typeof raw === 'object') {
    if (Array.isArray(raw.items)) return raw.items.map(mapEntityFields);
    if (Array.isArray(raw.data)) return raw.data.map(mapEntityFields);
    if (Array.isArray(raw.results)) return raw.results.map(mapEntityFields);
    if (Array.isArray(raw.courses)) return raw.courses.map(mapEntityFields);
    return mapEntityFields(raw);
  }

  return raw;
}

function mapEntityFields(item) {
  if (!item || typeof item !== 'object') return item;
  const normalized = { ...item };

  if (item.course_id && !item.id) normalized.id = item.course_id;
  if (item.video_url && !item.videoUrl) normalized.videoUrl = item.video_url;
  if (item.is_completed !== undefined && item.isCompleted === undefined) normalized.isCompleted = item.is_completed;
  if (item.thumbnail_url && !item.thumbnailUrl) normalized.thumbnailUrl = item.thumbnail_url;
  if (item.enrollment_count !== undefined && item.enrolledCount === undefined) normalized.enrolledCount = item.enrollment_count;
  if (item.duration_seconds !== undefined && item.durationSeconds === undefined) normalized.durationSeconds = item.duration_seconds;
  if (item.full_name && !item.fullName) normalized.fullName = item.full_name;

  return normalized;
}

// ==================== 4. DUAL-FORMAT SMART LOGIN ====================
export async function smartLogin(identifier, password) {
  const formPayload = new URLSearchParams();
  formPayload.append('username', identifier);
  formPayload.append('password', password);

  try {
    const res = await axios.post(`${API_BASE_URL}/auth/login`, formPayload, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    const data = res.data;
    if (data.access_token) {
      localStorage.setItem('access_token', data.access_token);
      axiosClient.defaults.headers.common.Authorization = `Bearer ${data.access_token}`;
    }
    if (data.refresh_token) {
      localStorage.setItem('refresh_token', data.refresh_token);
    }
    return { success: true, data };
  } catch (formError) {
    try {
      const resJson = await axios.post(`${API_BASE_URL}/auth/login`, {
        email: identifier,
        username: identifier,
        password: password,
      });
      const data = resJson.data;
      if (data.access_token) {
        localStorage.setItem('access_token', data.access_token);
        axiosClient.defaults.headers.common.Authorization = `Bearer ${data.access_token}`;
      }
      if (data.refresh_token) {
        localStorage.setItem('refresh_token', data.refresh_token);
      }
      return { success: true, data };
    } catch (jsonError) {
      const errorMsg = parseFastAPIError(jsonError || formError);
      throw new Error(errorMsg);
    }
  }
}

export { streamAgentChat, streamAgentChat as streamAIChat, createWebSocketClient } from './streamClient';

export default axiosClient;
