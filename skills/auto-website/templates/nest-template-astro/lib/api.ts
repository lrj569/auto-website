// API 基础配置 - 从 website-config 导入
import { apiConfig } from '@/website-config';

const API_CONFIG = {
  VIDOR_AI_BASE: apiConfig.baseUrl,
  APP_ID: apiConfig.appId,
};

// 通用请求头
const getHeaders = (includeAuth = true) => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-appid': API_CONFIG.APP_ID,
  };

  if (includeAuth) {
    const token = readSession()?.access_token;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  return headers;
};

// 通用错误处理
const handleApiError = async (response: Response) => {
  // 首先检查 HTTP 状态码
  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`HTTP Error ${response.status}: ${errorData || response.statusText}`);
  }

  // 解析 JSON 响应
  const result = await response.json();

  // 检查业务错误码
  if (result.code && result.code !== 200) {
    throw new Error(`${result.message || result.msg || 'Unknown error'}`);
  }

  return result;
};

export interface AuthSession {
  access_token: string;
  expire_at: number;
}

export const GOOGLE_SESSION_KEY = `google_session:${API_CONFIG.APP_ID}`;

export class UserInfoUnauthorizedError extends Error {}

function isValidSession(value: AuthSession | null): value is AuthSession {
  return Boolean(value && typeof value.access_token === 'string' && value.access_token.trim()
    && Number.isFinite(value.expire_at) && value.expire_at * 1000 > Date.now());
}

function readSession(): AuthSession | null {
  try {
    const session = JSON.parse(localStorage.getItem(GOOGLE_SESSION_KEY) ?? 'null') as AuthSession | null;
    return isValidSession(session) ? session : null;
  } catch {
    return null;
  }
}

export function normalizeEmail(email: string) {
  const address = email.trim().toLowerCase();
  const separator = address.lastIndexOf('@');
  const domain = address.slice(separator + 1);
  if (separator <= 0 || (domain !== 'gmail.com' && domain !== 'googlemail.com')) return address;

  const username = address.slice(0, separator).split('+', 1)[0].replace(/\./g, '');
  return `${username}@gmail.com`;
}

async function postAuth(path: string, payload: Record<string, string>) {
  const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/user/${path}`, {
    method: 'POST',
    headers: getHeaders(false),
    body: JSON.stringify(payload),
  });
  const result = await handleApiError(response);
  if (result?.code !== 200) throw new Error('The authentication request was unsuccessful.');
  return result;
}

async function requestSession(path: string, payload: Record<string, string>): Promise<AuthSession> {
  const { data } = await postAuth(path, payload);
  if (!isValidSession(data)) throw new Error('The sign-in service returned an invalid session.');
  return { access_token: data.access_token, expire_at: data.expire_at };
}

// 用户认证相关接口
export const authApi = {
  googleWebLogin: (idToken: string, ivcode: string) =>
    requestSession('google/web-login', { id_token: idToken, ivcode }),

  sendCode: async (email: string, purpose: 'auth' | 'reset_password') => {
    await postAuth('send_code', { email: normalizeEmail(email), purpose });
  },

  login: (email: string, password: string) =>
    requestSession('login', { email: normalizeEmail(email), password }),

  register: (email: string, password: string, code: string, ivcode: string) =>
    requestSession('register', { email: normalizeEmail(email), password, from_login: 'email_register', code, ivcode }),

  emailCodeAuth: (email: string, code: string, ivcode: string) =>
    requestSession('email_code_auth', { email: normalizeEmail(email), code, ivcode }),

  resetPassword: async (email: string, code: string, newPassword: string) => {
    await postAuth('reset_password', { email: normalizeEmail(email), code, new_password: newPassword });
  },

  readSession,
  saveSession: (session: AuthSession) => {
    localStorage.setItem(GOOGLE_SESSION_KEY, JSON.stringify(session));
  },
  clearTokens: () => {
    try {
      localStorage.removeItem(GOOGLE_SESSION_KEY);
    } catch {
      // Storage may be blocked by the browser.
    }
  },
};

// 用户信息相关接口
export const userApi = {
  // 获取用户信息
  getUserInfo: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/user/info`, {
      headers: getHeaders(),
      cache: 'no-store',
    });

    if (response.status === 401) {
      throw new UserInfoUnauthorizedError('Your session has expired. Please sign in again.');
    }
    const result = await response.json();
    if (result?.code === 401) {
      throw new UserInfoUnauthorizedError('Your session has expired. Please sign in again.');
    }
    if (!response.ok || result?.code !== 200 || !result.data) {
      throw new Error('Unable to load your account. Please try again.');
    }
    return result;
  },

  // 获取用户作品列表
  getUserOpusList: async (page: number = 1, pageSize: number = 30) => {
    const response = await fetch(
      `${API_CONFIG.VIDOR_AI_BASE}/api/user/opus_list?page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: getHeaders(),
      }
    );

    return handleApiError(response);
  },

  // 获取用户积分记录
  getTimesLog: async (page: number = 1, pageSize: number = 10) => {
    const response = await fetch(
      `${API_CONFIG.VIDOR_AI_BASE}/api/user/times_log?page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: getHeaders(),
      }
    );

    return handleApiError(response);
  },
  // 获取用户支付记录（为与页面调用保持一致）
  getPayLog: async (page: number = 1, pageSize: number = 10) => {
    const response = await fetch(
      `${API_CONFIG.VIDOR_AI_BASE}/api/user/pay_log?page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: getHeaders(),
      }
    );

    return handleApiError(response);
  },
  // 删除用户作品
  deleteOpus: async (opusId: number) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/opus/delete`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        opus_id: opusId,
      }),
    });

    return handleApiError(response);
  },
  // 获取推广链接
  getPromotionLink: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/user/promotion_link`, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleApiError(response);
  },

  // 获取推广统计数据
  getPromotionStatistics: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/user/promotion_statistics`, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleApiError(response);
  },

  // 获取推广收益明细
  getPromotionScoreLog: async (page: number = 1, pageSize: number = 10, status?: number) => {
    let url = `${API_CONFIG.VIDOR_AI_BASE}/api/user/promotion_score_log?page=${page}&page_size=${pageSize}`;
    if (status !== undefined) {
      url += `&status=${status}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleApiError(response);
  },

  // 获取推广用户列表
  getPromotionUsers: async (page: number = 1, pageSize: number = 10) => {
    const response = await fetch(
      `${API_CONFIG.VIDOR_AI_BASE}/api/user/promotion_users?page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: getHeaders(),
      }
    );

    return handleApiError(response);
  },

  // 注销账户
  closeAccount: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/user/close_account`, {
      method: 'POST',
      headers: getHeaders(),
    });

    return handleApiError(response);
  },
};

// 支付相关接口
export const paymentApi = {
  // 创建PayPal支付会话
  createPaypalSession: async (priceId: string) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/pay/anyway`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        price_id: priceId,
      }),
    });

    return handleApiError(response);
  },

  // 获取订阅记录
  getSubscriptions: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/pay/subscriptions`, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleApiError(response);
  },

  // 获取支付记录（对齐 seedance 实现）
  getPayLog: async (page: number = 1, pageSize: number = 10) => {
    const response = await fetch(
      `${API_CONFIG.VIDOR_AI_BASE}/api/user/pay_log?page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: getHeaders(),
      }
    );

    return handleApiError(response);
  },

  // 取消订阅
  cancelSubscription: async (id: number) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/pay/subscription/cancel`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        id: id,
      }),
    });

    return handleApiError(response);
  },

  // 创建发票（与 seedance 保持一致）
  createInvoice: async (params: {
    company_name: string;
    company_address?: string;
    pay_log_id: number;
  }) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/pay/create_invoice`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(params),
    });

    return handleApiError(response);
  },
};

export const videoApi = {
  // 文生视频接口
  textToVideo: async (params: {
    prompt: string;
    resolution: string;
    ratio: string;
    duration: number;
    framepersecond?: number;
  }) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/task/volcengine/text2video`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        prompt: params.prompt,
        resolution: params.resolution,
        ratio: params.ratio,
        duration: params.duration,
        framepersecond: params.framepersecond || 24,
      }),
    });

    return handleApiError(response);
  },

  // 图生视频接口
  imageToVideo: async (params: {
    prompt: string;
    resolution: string;
    duration: number;
    framepersecond?: number;
    image_file: File;
    image_tail_file?: File; // 尾帧图片，非必须
  }) => {
    console.log(params);
    const formData = new FormData();
    formData.append('prompt', params.prompt);
    formData.append('resolution', params.resolution);
    formData.append('duration', params.duration.toString());
    formData.append('framepersecond', (params.framepersecond || 24).toString());
    formData.append('image_file', params.image_file);
    
    // 如果提供了尾帧图片，则添加到 FormData
    if (params.image_tail_file) {
      formData.append('image_tail_file', params.image_tail_file);
    }

    console.log(formData);

    // 为FormData请求创建特殊的头部（不包含Content-Type，让浏览器自动设置）
    const token = readSession()?.access_token;
    const headers: Record<string, string> = {
      'x-appid': API_CONFIG.APP_ID,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/task/volcengine/img2video`, {
      method: 'POST',
      headers: headers,
      body: formData,
    });

    return handleApiError(response);
  },


  // 检查任务状态接口
  checkTaskStatus: async (taskId: string) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/task/volcengine/check_task_status?task_id=${taskId}`, {
      method: 'GET',
      headers: getHeaders(),
    });

    return handleApiError(response);
  },



  // 轮询检查任务状态，直到完成或失败
  pollTaskStatus: async (
    taskId: string,
    onProgress?: (progress: number, statusMsg: string) => void
  ): Promise<{ video_url: string; status: number; status_msg: string }> => {
    return new Promise((resolve, reject) => {
      const poll = async () => {
        try {
          const result = await videoApi.checkTaskStatus(taskId);

          if (result.code !== 200) {
            reject(new Error(result.msg || 'Task check failed'));
            return;
          }

          const { status, status_msg, video_url, progress } = result.data;

          // 更新进度
          if (onProgress) {
            const progressNum = parseFloat(progress) * 100;
            onProgress(progressNum, status_msg);
          }

          if (status === 1) {
            // 任务完成
            resolve({
              video_url: video_url,
              status,
              status_msg
            });
          } else if (status === -1) {
            // 任务失败
            reject(new Error(status_msg || 'Task failed'));
          } else {
            // 任务进行中，2秒后继续轮询
            setTimeout(poll, 2000);
          }
        } catch (error) {
          reject(error);
        }
      };

      poll();
    });
  },

  // Seedance 1.5 Pro - 文生视频接口
  seedance15TextToVideo: async (params: {
    prompt: string;
    resolution: string;
    duration: number;
    camerafixed: boolean;
    audio: boolean;
  }) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/task/volcengine/seedance1.5/text2video`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        prompt: params.prompt,
        resolution: params.resolution,
        duration: params.duration,
        camerafixed: params.camerafixed,
        audio: params.audio,
      }),
    });

    return handleApiError(response);
  },

  // Seedance 1.5 Pro - 图生视频接口
  seedance15ImageToVideo: async (params: {
    prompt: string;
    resolution: string;
    duration: number;
    image_file: File;
    image_tail_file?: File;
    camerafixed: boolean;
    audio: boolean;
  }) => {
    const formData = new FormData();
    formData.append('prompt', params.prompt);
    formData.append('resolution', params.resolution);
    formData.append('duration', params.duration.toString());
    formData.append('camerafixed', params.camerafixed.toString());
    formData.append('audio', params.audio.toString());
    formData.append('image_file', params.image_file);
    
    // 如果提供了尾帧图片，则添加到 FormData
    if (params.image_tail_file) {
      formData.append('image_tail_file', params.image_tail_file);
    }

    // 为FormData请求创建特殊的头部（不包含Content-Type，让浏览器自动设置）
    const token = readSession()?.access_token;
    const headers: Record<string, string> = {
      'x-appid': API_CONFIG.APP_ID,
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/task/volcengine/seedance1.5/img2video`, {
      method: 'POST',
      headers: headers,
      body: formData,
    });

    return handleApiError(response);
  },
};

// CMS相关接口
export const cmsApi = {
  // 获取友情链接列表（客户端版本）
  getFriendLinkList: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/cms/friendLinkList`, {
      method: 'GET',
      headers: getHeaders(false), // 不需要认证
    });

    return handleApiError(response);
  },

  // 博客点击统计
  trackBlogClick: async (url: string) => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/cms/statistics?url=${encodeURIComponent(url)}`, {
      method: 'GET',
      headers: getHeaders(false), // 不需要认证
    });

    return handleApiError(response);
  },
};

// 站点配置相关接口
export const websiteApi = {
  // 获取站点配置
  getConfig: async () => {
    const response = await fetch(`${API_CONFIG.VIDOR_AI_BASE}/api/website/config`, {
      method: 'GET',
      headers: getHeaders(false), // 不需要认证
    });

    return handleApiError(response);
  },

  // 获取公开作品列表
  getOpenOpusList: async (page: number = 1, pageSize: number = 10) => {
    const response = await fetch(
      `${API_CONFIG.VIDOR_AI_BASE}/api/website/open/opus_list?page=${page}&page_size=${pageSize}`,
      {
        method: 'GET',
        headers: getHeaders(false), // 不需要认证
      }
    );

    return handleApiError(response);
  },
};
// 重新导出FriendLink类型以保持兼容性
export type { FriendLink } from './server-api';

// 带重试机制的API调用（用于依赖token的接口）
export const apiWithRetry = async <T>(
  apiCall: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const token = readSession()?.access_token;
      if (!token) {
        // 如果没有token，等待一段时间后重试
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      return await apiCall();
    } catch (error) {
      console.error(`API call failed (attempt ${i + 1}/${maxRetries}):`, error);

      if (i === maxRetries - 1) {
        throw error;
      }

      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }

  throw new Error('API call failed after maximum retries');
};

// 导出所有API
export const api = {
  auth: authApi,
  user: userApi,
  payment: paymentApi,
  website: websiteApi,
  cms: cmsApi,
  video: videoApi,

  withRetry: apiWithRetry,
};
