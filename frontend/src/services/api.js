const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const config = {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  };

  let response;
  try {
    response = await fetch(url, config);
  } catch {
    throw new ApiError(
      'Cannot reach the MediRoute backend server. Make sure backend is running on port 5000.',
      0
    );
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const healthAPI = {
  check: () => request('/api/health'),
};

export const authAPI = {
  demoHospitals: () => request('/api/auth/demo-hospitals'),
  login: (email, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () =>
    request('/api/auth/logout', {
      method: 'POST',
    }),
  me: () => request('/api/auth/me'),
};

export const hospitalAPI = {
  list: () => request('/api/hospitals'),
  getById: (id) => request(`/api/hospitals/${id}`),
  updateResources: (id, payload) =>
    request(`/api/hospitals/${id}/resources`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

export const ambulanceAPI = {
  list: () => request('/api/ambulances'),
  updateStatus: (id, payload) =>
    request(`/api/ambulances/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

export const emergencyAPI = {
  list: () => request('/api/emergencies'),
  getById: (id) => request(`/api/emergencies/${id}`),
  create: (payload) =>
    request('/api/emergencies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  recommend: (id) =>
    request(`/api/emergencies/${id}/recommend`, {
      method: 'POST',
    }),
  sendPreAlert: (id, hospitalId) =>
    request(`/api/emergencies/${id}/pre-alert`, {
      method: 'POST',
      body: JSON.stringify({ hospitalId }),
    }),
  respond: (id, decision, reason = '') =>
    request(`/api/emergencies/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify({ decision, reason }),
    }),
  assign: (id, ambulanceId, hospitalId) =>
    request(`/api/emergencies/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({ ambulanceId, hospitalId }),
    }),
};

export const simulationAPI = {
  getTraffic: () => request('/api/simulation/traffic'),
  updateTraffic: (payload) =>
    request('/api/simulation/traffic', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  simulateUnavailable: (payload) =>
    request('/api/simulation/unavailable', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  run: (payload) =>
    request('/api/simulation/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reset: () =>
    request('/api/simulation/reset', {
      method: 'POST',
    }),
};
