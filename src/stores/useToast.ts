import { create } from "zustand";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastState {
  message: string | null;
  tone: "neutral" | "accent" | "danger";
  action?: ToastAction;
  show: (
    message: string,
    tone?: ToastState["tone"],
    options?: { durationMs?: number; action?: ToastAction },
  ) => void;
  hide: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useToast = create<ToastState>((set) => ({
  message: null,
  tone: "neutral",
  action: undefined,
  show: (message, tone = "neutral", options) => {
    if (timer) clearTimeout(timer);
    set({ message, tone, action: options?.action });
    const duration = options?.durationMs ?? 2600;
    timer = setTimeout(() => set({ message: null, action: undefined }), duration);
  },
  hide: () => {
    if (timer) clearTimeout(timer);
    set({ message: null, action: undefined });
  },
}));
