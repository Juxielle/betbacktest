import axios from 'axios';
import { appConfig } from '@/shared/config/appConfig';

export const httpClient = axios.create({
  baseURL: appConfig.apiBaseUrl,
  withCredentials: true,
  withXSRFToken: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});
