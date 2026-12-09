/**
 * Shared debounced localStorage write scheduler for budget devices & Telegram WebView.
 * Buffers frequent synchronous JSON.stringify/setItem calls (default 500ms trailing)
 * and flushes pending writes automatically before tab hide / unload.
 */

type WriteTask = () => void;

const DEFAULT_DEBOUNCE_MS = 500;

class DebouncedStorageScheduler {
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private pendingTasks = new Map<string, WriteTask>();
  private listenersAttached = false;

  private ensureLifecycleListeners() {
    if (this.listenersAttached || typeof window === 'undefined') return;
    this.listenersAttached = true;

    const flushAll = () => {
      this.flush();
    };

    window.addEventListener('pagehide', flushAll);
    window.addEventListener('beforeunload', flushAll);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          this.flush();
        }
      });
    }
  }

  schedule(key: string, writeTask: WriteTask, delayMs = DEFAULT_DEBOUNCE_MS) {
    this.ensureLifecycleListeners();
    this.pendingTasks.set(key, writeTask);

    const existingTimer = this.timers.get(key);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      this.timers.delete(key);
      const task = this.pendingTasks.get(key);
      this.pendingTasks.delete(key);
      if (task) {
        try {
          task();
        } catch (err) {
          console.error(`Debounced storage write failed for "${key}":`, err);
        }
      }
    }, delayMs);

    this.timers.set(key, timer);
  }

  cancel(key: string) {
    const existingTimer = this.timers.get(key);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
      this.timers.delete(key);
    }
    this.pendingTasks.delete(key);
  }

  flush(key?: string) {
    if (key) {
      const existingTimer = this.timers.get(key);
      if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
        this.timers.delete(key);
      }
      const task = this.pendingTasks.get(key);
      this.pendingTasks.delete(key);
      if (task) {
        task();
      }
      return;
    }

    const keys = Array.from(this.pendingTasks.keys());
    for (const k of keys) {
      this.flush(k);
    }
  }

  hasPending(key?: string): boolean {
    if (key) return this.pendingTasks.has(key);
    return this.pendingTasks.size > 0;
  }
}

export const storageDebounce = new DebouncedStorageScheduler();
