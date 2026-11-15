/**
 * Download a blob/file from an authenticated API response (CSV or JSON).
 */
export function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
}

/**
 * Fetch CSV from a list endpoint that accepts `format=csv` with the same filters.
 */
export async function downloadTimesheetCsv(api, path, params = {}, filename = 'export.csv') {
  const response = await api.get(path, {
    params: { ...params, format: 'csv', page: undefined, limit: undefined },
    responseType: 'blob',
  });
  const type = response.headers?.['content-type'] || '';
  if (type.includes('application/json')) {
    const text = await response.data.text();
    let message = 'Export failed';
    try {
      message = JSON.parse(text)?.message || message;
    } catch {
      /* keep default */
    }
    throw new Error(message);
  }
  downloadBlob(response.data, filename);
}

/** Inclusive YYYY-MM-DD bounds for a calendar month (local). */
export function monthDateBounds(monthDate) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const start = new Date(year, month, 1);
  const end = new Date(year, month + 1, 0);
  const pad = (n) => String(n).padStart(2, '0');
  const toApi = (d) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return { startDate: toApi(start), endDate: toApi(end) };
}
