/** Shared React Query freshness for admin ops console surfaces. */
export const OPS_STALE_MS = 60_000;
export const OPS_INSIGHTS_STALE_MS = 90_000;

export const opsQueryDefaults = {
  staleTime: OPS_STALE_MS,
  refetchOnWindowFocus: false,
};
