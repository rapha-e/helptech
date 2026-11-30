export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  durationMs?: number;
}

type ToastListener = (toasts: ToastItem[]) => void;

let currentToasts: ToastItem[] = [];
const listeners = new Set<ToastListener>();

function emit() {
  listeners.forEach((fn) => fn([...currentToasts]));
}

export function subscribeToasts(listener: ToastListener): () => void {
  listeners.add(listener);
  listener([...currentToasts]);
  return () => {
    listeners.delete(listener);
  };
}

export function dismissToast(id: string) {
  currentToasts = currentToasts.filter((t) => t.id !== id);
  emit();
}

export function showToast(
  message: string,
  type: ToastType = 'info',
  options?: { title?: string; durationMs?: number }
) {
  const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const durationMs = options?.durationMs ?? (type === 'error' ? 5200 : 3800);
  const item: ToastItem = {
    id,
    type,
    title: options?.title,
    message,
    durationMs
  };
  currentToasts = [...currentToasts.slice(-4), item];
  emit();

  if (durationMs > 0 && typeof window !== 'undefined') {
    window.setTimeout(() => {
      dismissToast(id);
    }, durationMs);
  }
  return id;
}

export const toast = {
  success: (message: string, title?: string) => showToast(message, 'success', { title }),
  error: (message: string, title?: string) => showToast(message, 'error', { title }),
  warning: (message: string, title?: string) => showToast(message, 'warning', { title }),
  info: (message: string, title?: string) => showToast(message, 'info', { title })
};
