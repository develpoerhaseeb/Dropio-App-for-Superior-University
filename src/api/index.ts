import { mockApi } from './mockApi';
import { httpApi } from './httpApi';
import type { ApiClient } from './client';

// Determine backend client based on VITE_USE_MOCK (default true)
const useMockEnv = import.meta.env.VITE_USE_MOCK;
const isMock = useMockEnv === undefined || useMockEnv === 'true' || useMockEnv === true;

export const api: ApiClient = isMock ? mockApi : httpApi;

// Re-export core modules
export * from './types';
export * from './client';
export { mockApi } from './mockApi';
export { httpApi } from './httpApi';

// Re-export geocoding & routing helpers
export { calculateDistance } from './geocode';
export {
  getRoute,
  getMultiStopRoute,
  searchNominatim,
  type NominatimPlace,
} from './routing';

// Re-export mock helpers for backward-compatible test & dev tooling
export {
  getStoredAlerts,
  saveStoredAlerts,
  getStoredRides,
  saveStoredRides,
  getStoredRequests,
  saveStoredRequests,
  attachSeatsToRide,
  getCurrentAuthUser,
  getAllRidesWithSeats,
  getRecentPlaces,
  saveRecentPlace,
} from './mockApi';

export {
  initializeStore,
  getStoredAccounts,
  saveStoredAccounts,
  createAccount,
  findAccountByEmail,
  getCurrentStoredUser,
  setCurrentStoredUser,
  resetAllData,
} from './store';
