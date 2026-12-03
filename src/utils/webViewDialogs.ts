export interface WebViewConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isDestructive?: boolean;
}

type ConfirmHandler = (options: WebViewConfirmOptions) => Promise<boolean>;

let registeredConfirmHandler: ConfirmHandler | null = null;

export function registerConfirmDialogHandler(handler: ConfirmHandler | null): void {
  registeredConfirmHandler = handler;
}

/**
 * WebView-safe confirmation dialog helper.
 * Uses the mounted M3Dialog host first, falling back to Telegram.WebApp.showConfirm when available.
 * Never calls browser-blocking window.confirm().
 */
export function requestWebViewConfirm(options: WebViewConfirmOptions): Promise<boolean> {
  if (registeredConfirmHandler) {
    return registeredConfirmHandler(options);
  }

  const tg = typeof window !== 'undefined' ? window.Telegram?.WebApp : undefined;
  if (tg && typeof tg.showConfirm === 'function') {
    return new Promise((resolve) => {
      try {
        tg.showConfirm(options.message, (confirmed) => resolve(Boolean(confirmed)));
      } catch {
        resolve(false);
      }
    });
  }

  return Promise.resolve(false);
}
