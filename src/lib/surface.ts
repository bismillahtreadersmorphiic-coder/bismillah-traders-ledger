import { RuntimeSurface } from '../types';

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

export function detectRuntimeSurface(): RuntimeSurface {
  if (typeof window === 'undefined') return 'web';
  if (window.Capacitor?.isNativePlatform?.()) return 'apk';
  const params = new URLSearchParams(window.location.search);
  const surfaceParam = params.get('surface');
  if (surfaceParam === 'apk') return 'apk';
  const path = window.location.pathname.toLowerCase();
  if (path === '/apk' || path.startsWith('/apk/')) return 'apk';
  return 'web';
}

export function parseBillDeepLink(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/bill\/([^/]+)$/i);
  if (match && match[1]) {
    return decodeURIComponent(match[1]);
  }
  const params = new URLSearchParams(window.location.search);
  return params.get('billId');
}

export function isCustomerGatePath(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  return path === '/customer' || path === '/portal' || path === '/mera-hisaab';
}

export function detectLowEndDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const lowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2;
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4 && /Android/i.test(navigator.userAgent);
  return reducedMotion || lowMemory || lowCores;
}
