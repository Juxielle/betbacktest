export const appConfig = {
  appName: import.meta.env.VITE_APP_NAME ?? 'BETLAB',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/v1',
  defaultLocale: import.meta.env.VITE_DEFAULT_LOCALE ?? 'fr',
  virtualOnly: true,
} as const;
