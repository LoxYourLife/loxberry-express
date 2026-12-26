const system = '/admin/express/system';

const request = async (url, options = {}) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(options.timeout || 5000), ...options });
  if (!response.ok) throw new Error(`${response.status}`);
  return response;
};

export const loadConfig = async () => (await request(`${system}/config`)).json();
export const saveConfig = (config) =>
  request(`${system}/config`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) });
export const clearLogs = () =>
  Promise.all([request(`${system}/log`, { method: 'DELETE' }), request(`${system}/error-log`, { method: 'DELETE' })]);
// Works without Express and its manager: index.cgi restarts both
export const restartServices = () =>
  request('/admin/plugins/express/index.cgi', { method: 'POST', body: new URLSearchParams({ ajax: 'restart' }), timeout: 60000 });
