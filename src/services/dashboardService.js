import httpClient from './httpClient.js';

function buildPeriodParams({ month, year } = {}) {
  const params = {};
  if (month !== undefined && month !== null && month !== '') params.month = Number(month);
  if (year !== undefined && year !== null && year !== '') params.year = Number(year);
  return params;
}

export async function fetchRentabilidadForFinca(fincaId, filters = {}) {
  const numericFincaId = Number(fincaId);
  if (!Number.isInteger(numericFincaId) || numericFincaId <= 0) {
    throw new Error('Selecciona una finca válida para consultar su rentabilidad.');
  }

  try {
    const response = await httpClient.get(`/api/dashboard/finca/${numericFincaId}/rentabilidad`, {
      params: buildPeriodParams(filters),
    });
    const data = response.data;
    if (!data || !Array.isArray(data.cultivos) || !data.summary) {
      throw new Error('La respuesta de rentabilidad no tiene el formato esperado.');
    }
    return data;
  } catch (error) {
    const message = error.response?.data?.error || error.response?.data?.message || error.message;
    throw new Error(message || 'No se pudo cargar el análisis de rentabilidad.', { cause: error });
  }
}

export async function fetchDashboardForFinca(fincaId, filters = {}) {
  const numericFincaId = Number(fincaId);
  if (!Number.isInteger(numericFincaId) || numericFincaId <= 0) {
    throw new Error('Selecciona una finca válida para cargar el dashboard.');
  }

  const params = buildPeriodParams(filters);

  try {
    const response = await httpClient.get(`/api/dashboard/finca/${numericFincaId}`, {
      params,
    });
    const data = response.data;
    if (!data || !Array.isArray(data.rentability)) {
      throw new Error('La respuesta del dashboard no contiene datos de rentabilidad válidos.');
    }
    return data;
  } catch (error) {
    const message = error.response?.data?.error || error.response?.data?.message || error.message;
    throw new Error(message || 'No se pudo cargar el dashboard.', { cause: error });
  }
}
