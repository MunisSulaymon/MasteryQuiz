import React, { useState, useEffect, useCallback, useId } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Check, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useLanguage } from '../../context/LanguageContext';
import { triggerHaptic } from '../../services/telegramService';

interface RippleItem {
  id: number;
  x: number;
  y: number;
  size: number;
}

let nextRippleId = 1;

export function useM3Ripple() {
  const [ripples, setRipples] = useState<RippleItem[]>([]);

  const triggerRipple = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    const id = nextRippleId++;
    setRipples(prev => [...prev.slice(-3), { id, x, y, size }]);
    setTimeout(() => {
      setRipples(prev => prev.filter(r => r.id !== id));
    }, 500);
  }, []);

  const RippleLayer = () => (
    <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
      {ripples.map(r => (
        <span
          key={r.id}
          className="m3-ripple-circle"
          style={{
            left: r.x,
            top: r.y,
            width: r.size,
            height: r.size,
          }}
        />
      ))}
    </span>
  );

  return { triggerRipple, RippleLayer };
}

/* ==========================================================================
   M3 BUTTON (Filled, Tonal, Outlined, Text, Elevated, Destructive)
   ========================================================================== */

export interface M3ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  fullWidth?: boolean;
  href?: string;
  target?: string;
  rel?: string;
  onAnchorClick?: React.MouseEventHandler<HTMLAnchorElement>;
}

export const M3Button: React.FC<M3ButtonProps> = ({
  variant = 'filled',
  size = 'md',
  icon,
  fullWidth = false,
  className,
  children,
  onPointerDown,
  disabled,
  type = 'button',
  href,
  target,
  rel,
  onAnchorClick,
  ...rest
}) => {
  const { triggerRipple, RippleLayer } = useM3Ripple();

  const variantClasses: Record<NonNullable<M3ButtonProps['variant']>, string> = {
    filled:
      'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:brightness-105 shadow-[var(--md-sys-elevation-1)]',
    tonal:
      'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] hover:brightness-95',
    outlined:
      'bg-transparent border border-[var(--md-sys-color-outline)] text-[var(--md-sys-color-primary)] hover:bg-[color-mix(in_srgb,var(--md-sys-color-primary)_8%,transparent)]',
    text:
      'bg-transparent text-[var(--md-sys-color-primary)] hover:bg-[color-mix(in_srgb,var(--md-sys-color-primary)_8%,transparent)]',
    elevated:
      'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-primary)] shadow-[var(--md-sys-elevation-2)] hover:bg-[var(--md-sys-color-surface-container)]',
    destructive:
      'bg-[var(--md-sys-color-error)] text-[var(--md-sys-color-on-error)] hover:brightness-105 shadow-[var(--md-sys-elevation-1)]',
  };

  const sizeClasses: Record<NonNullable<M3ButtonProps['size']>, string> = {
    sm: 'min-h-[40px] px-4 py-2 text-xs gap-1.5',
    md: 'min-h-[44px] px-5 py-2.5 text-sm gap-2',
    lg: 'min-h-[52px] px-7 py-3.5 text-sm gap-2.5',
  };

  const sharedClassName = cn(
    'relative inline-flex items-center justify-center rounded-full font-semibold tracking-[0.01em] max-w-full min-w-0 whitespace-normal sm:whitespace-nowrap text-center leading-tight shrink-0 select-none transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:pointer-events-none cursor-pointer m3-focus-ring no-underline',
    variantClasses[variant],
    sizeClasses[size],
    fullWidth && 'w-full',
    className
  );

  if (href) {
    return (
      <a
        href={href}
        target={target}
        rel={rel}
        onClick={onAnchorClick}
        onPointerDown={(e) => {
          triggerRipple(e);
          triggerHaptic('light');
        }}
        className={sharedClassName}
      >
        <RippleLayer />
        {icon && <span className="shrink-0 relative z-10 flex items-center">{icon}</span>}
        {children && <span className="relative z-10 flex items-center gap-1.5">{children}</span>}
      </a>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      onPointerDown={(e) => {
        if (!disabled) {
          triggerRipple(e);
          triggerHaptic('light');
        }
        onPointerDown?.(e);
      }}
      className={sharedClassName}
      {...rest}
    >
      <RippleLayer />
      {icon && <span className="shrink-0 relative z-10 flex items-center">{icon}</span>}
      {children && <span className="relative z-10 flex items-center gap-1.5">{children}</span>}
    </button>
  );
};

/* ==========================================================================
   M3 FAB (Frosted Glass Tonal Floating Action Button)
   ========================================================================== */

export interface M3FABProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  label?: string;
}

export const M3FAB: React.FC<M3FABProps> = ({ icon, label, className, onPointerDown, ...rest }) => {
  const { triggerRipple, RippleLayer } = useM3Ripple();
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        triggerRipple(e);
        triggerHaptic('medium');
        onPointerDown?.(e);
      }}
      className={cn(
        'relative inline-flex items-center justify-center gap-2.5 min-h-[56px] rounded-[16px] m3-glass-tonal text-[var(--md-sys-color-on-primary-container)] font-semibold text-sm px-5 shadow-[var(--md-sys-elevation-3)] hover:brightness-95 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0 m3-focus-ring',
        !label && 'w-14 px-0',
        className
      )}
      {...rest}
    >
      <RippleLayer />
      <span className="relative z-10 flex items-center">{icon}</span>
      {label && <span className="relative z-10">{label}</span>}
    </button>
  );
};

/* ==========================================================================
   M3 CARD (Elevated, Filled, Outlined — Solid surfaces for readability)
   ========================================================================== */

export interface M3CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'elevated' | 'filled' | 'outlined';
}

export const M3Card: React.FC<M3CardProps> = ({
  variant = 'elevated',
  className,
  children,
  ...rest
}) => {
  const variantClasses = {
    elevated:
      'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]/45 shadow-[var(--md-sys-elevation-1)]',
    filled:
      'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-transparent',
    outlined:
      'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]',
  };

  return (
    <div
      className={cn(
        'rounded-[24px] min-w-0 max-w-full transition-all duration-200',
        variantClasses[variant],
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
};

/* ==========================================================================
   M3 CHIP (Filter / Assist / Input interactive pill)
   ========================================================================== */

export interface M3ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  icon?: React.ReactNode;
}

export const M3Chip: React.FC<M3ChipProps> = ({
  selected = false,
  icon,
  children,
  className,
  onPointerDown,
  ...rest
}) => {
  const { triggerRipple, RippleLayer } = useM3Ripple();
  return (
    <button
      type="button"
      aria-pressed={selected}
      onPointerDown={(e) => {
        triggerRipple(e);
        triggerHaptic('selection');
        onPointerDown?.(e);
      }}
      className={cn(
        'relative inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-[10px] text-xs font-semibold transition-all max-w-full min-w-0 whitespace-normal sm:whitespace-nowrap text-left shrink-0 cursor-pointer m3-focus-ring',
        selected
          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border border-transparent'
          : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container)]',
        className
      )}
      {...rest}
    >
      <RippleLayer />
      {selected ? <Check className="w-3.5 h-3.5 shrink-0 relative z-10" /> : icon && <span className="relative z-10">{icon}</span>}
      <span className="relative z-10">{children}</span>
    </button>
  );
};

/* ==========================================================================
   M3 TEXT FIELD (Outlined with Floating Label)
   ========================================================================== */

export interface M3TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  leadingIcon?: React.ReactNode;
}

export const M3TextField: React.FC<M3TextFieldProps> = ({
  label,
  error,
  leadingIcon,
  className,
  id,
  placeholder = ' ',
  ...rest
}) => {
  const autoId = useId();
  const inputId = id || autoId;

  return (
    <div className={cn('w-full max-w-full min-w-0', className)}>
      <div className="relative w-full min-w-0">
        {leadingIcon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)] pointer-events-none">
            {leadingIcon}
          </span>
        )}
        <input
          id={inputId}
          placeholder={placeholder}
          className={cn(
            'peer w-full max-w-full min-w-0 box-border min-h-[52px] pt-5 pb-2 px-4 rounded-[14px] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] text-base sm:text-sm font-medium border transition-colors outline-none',
            leadingIcon && 'pl-11',
            error
              ? 'border-[var(--md-sys-color-error)] focus:border-[var(--md-sys-color-error)]'
              : 'border-[var(--md-sys-color-outline-variant)] focus:border-[var(--md-sys-color-primary)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--md-sys-color-primary)_20%,transparent)]'
          )}
          {...rest}
        />
        <label
          htmlFor={inputId}
          className={cn(
            'absolute top-2 left-4 right-4 truncate text-[11px] font-semibold tracking-wide transition-all pointer-events-none',
            'peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm peer-placeholder-shown:font-medium',
            'peer-focus:top-2 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-semibold',
            leadingIcon && 'left-11 peer-placeholder-shown:left-11 peer-focus:left-11',
            error
              ? 'text-[var(--md-sys-color-error)]'
              : 'text-[var(--md-sys-color-on-surface-variant)] peer-focus:text-[var(--md-sys-color-primary)]'
          )}
        >
          {label}
        </label>
      </div>
      {error && (
        <p className="mt-1.5 px-1 text-xs font-medium text-[var(--md-sys-color-error)]">{error}</p>
      )}
    </div>
  );
};

/* ==========================================================================
   M3 SWITCH
   ========================================================================== */

export interface M3SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
}

export const M3Switch: React.FC<M3SwitchProps> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => {
      triggerHaptic('selection');
      onChange(!checked);
    }}
    className={cn(
      'relative inline-flex items-center w-[52px] h-[32px] rounded-full p-1 transition-colors duration-200 shrink-0 cursor-pointer m3-focus-ring border-2',
      checked
        ? 'bg-[var(--md-sys-color-primary)] border-[var(--md-sys-color-primary)]'
        : 'bg-[var(--md-sys-color-surface-container-highest)] border-[var(--md-sys-color-outline)]',
      disabled && 'opacity-45 pointer-events-none'
    )}
  >
    <span
      className={cn(
        'flex items-center justify-center rounded-full transition-all duration-200 shadow-xs',
        checked
          ? 'w-6 h-6 translate-x-5 bg-[var(--md-sys-color-on-primary)] text-[var(--md-sys-color-primary)]'
          : 'w-4 h-4 translate-x-0.5 bg-[var(--md-sys-color-outline)] text-transparent'
      )}
    >
      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
    </span>
  </button>
);

/* ==========================================================================
   M3 SLIDER
   ========================================================================== */

export interface M3SliderProps {
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (val: number) => void;
  ariaLabel?: string;
  className?: string;
}

export const M3Slider: React.FC<M3SliderProps> = ({
  min,
  max,
  step = 1,
  value,
  onChange,
  ariaLabel,
  className,
}) => (
  <input
    type="range"
    min={min}
    max={max}
    step={step}
    value={value}
    aria-label={ariaLabel}
    onChange={(e) => onChange(Number(e.target.value))}
    className={cn(
      'w-full h-2 rounded-full appearance-none cursor-pointer bg-[var(--md-sys-color-surface-container-highest)] accent-[var(--md-sys-color-primary)] m3-focus-ring',
      className
    )}
  />
);

/* ==========================================================================
   M3 TABS
   ========================================================================== */

export interface M3TabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export function M3Tabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  idPrefix = 'm3',
  ariaLabel,
  className,
}: {
  tabs: M3TabOption<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  idPrefix?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const { t } = useLanguage();
  const { triggerRipple, RippleLayer } = useM3Ripple();
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const activeEl = tabRefs.current[activeTab];
    if (activeEl) {
      activeEl.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeTab]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex !== null) {
      e.preventDefault();
      const nextTab = tabs[nextIndex];
      onChange(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel || t('dashboard.tabsAria')}
      aria-orientation="horizontal"
      className={cn(
        'flex items-center gap-1 p-1.5 rounded-[18px] bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)]/50 overflow-x-auto custom-scrollbar scroll-px-2 snap-x',
        className
      )}
    >
      {tabs.map((tab, index) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el;
            }}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            onPointerDown={(e) => triggerRipple(e)}
            onClick={() => {
              triggerHaptic('selection');
              onChange(tab.id);
            }}
            onKeyDown={(e) => handleKeyDown(e, index)}
            className={cn(
              'relative overflow-hidden snap-center flex-none md:flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-[14px] text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer m3-focus-ring',
              isActive
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] shadow-[var(--md-sys-elevation-1)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[color-mix(in_srgb,var(--md-sys-color-on-surface)_8%,transparent)]'
            )}
          >
            <RippleLayer />
            {tab.icon && <span className="relative z-10 flex items-center">{tab.icon}</span>}
            <span className="relative z-10">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   M3 SNACKBAR (Frosted Glass Floating Notification)
   ========================================================================== */

export const M3Snackbar: React.FC<{
  message: string | null;
  icon?: React.ReactNode;
  tone?: 'default' | 'success' | 'error' | 'warning';
  className?: string;
}> = ({ message, icon, tone = 'default', className }) => {
  const snackbarContent = (
    <AnimatePresence>
      {message && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ duration: 0.2 }}
          className={cn(
            'fixed tg-safe-fab-bottom md:bottom-6 left-1/2 -translate-x-1/2 z-[100050] px-5 py-3.5 rounded-[16px] m3-glass-elevated flex items-center gap-3 text-xs sm:text-sm font-semibold max-w-[calc(100%-2rem)] shadow-[var(--md-sys-elevation-3)]',
            tone === 'success' && 'text-[var(--md-sys-color-success)] border-[var(--md-sys-color-success)]/35',
            tone === 'error' && 'text-[var(--md-sys-color-error)] border-[var(--md-sys-color-error)]/35',
            tone === 'warning' && 'text-amber-700 dark:text-amber-300 border-amber-500/40',
            tone === 'default' && 'text-[var(--md-sys-color-on-surface)]',
            className
          )}
        >
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="truncate">{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined' || !document.documentElement) return null;
  return createPortal(snackbarContent, document.documentElement);
};

/* ==========================================================================
   M3 DIALOG / GLASS SHEET (Accessible modal & mobile sheet container)
   ========================================================================== */

let openDialogLockCount = 0;
let previousBodyOverflow: string | null = null;

export interface M3DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  icon?: React.ReactNode;
  variant?: 'dialog' | 'sheet';
  maxWidthClass?: string;
  zIndexClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const RESPONSIVE_MAX_WIDTH_MAP: Record<string, string> = {
  'max-w-sm': 'md:max-w-sm',
  'max-w-md': 'md:max-w-md',
  'max-w-lg': 'md:max-w-md lg:max-w-lg',
  'max-w-xl': 'md:max-w-lg lg:max-w-xl',
  'max-w-2xl': 'md:max-w-xl lg:max-w-2xl',
  'max-w-3xl': 'md:max-w-2xl lg:max-w-3xl',
};

export const M3Dialog: React.FC<M3DialogProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  variant = 'dialog',
  maxWidthClass = 'md:max-w-md lg:max-w-lg',
  zIndexClass = 'z-[99999]',
  footer,
  children,
}) => {
  const { t } = useLanguage();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    if (openDialogLockCount === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDialogLockCount += 1;

    return () => {
      openDialogLockCount = Math.max(0, openDialogLockCount - 1);
      if (openDialogLockCount === 0) {
        if (previousBodyOverflow) {
          document.body.style.overflow = previousBodyOverflow;
        } else {
          document.body.style.removeProperty('overflow');
        }
        previousBodyOverflow = null;
      }
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined' || !document.documentElement) return null;

  const resolvedMaxWidth =
    RESPONSIVE_MAX_WIDTH_MAP[maxWidthClass] || maxWidthClass;

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[99999] bg-black/80 flex items-center justify-center p-4 w-full max-w-full overflow-hidden h-full box-border',
        zIndexClass
      )}
      role="dialog"
      aria-modal="true"
      aria-label={title || t('common.dialogFallback')}
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full"
      />
      <motion.div
        initial={variant === 'sheet' ? { y: 32, opacity: 0 } : { scale: 0.94, opacity: 0, y: 12 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={variant === 'sheet' ? { y: 32, opacity: 0 } : { scale: 0.94, opacity: 0, y: 12 }}
        transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
        className={cn(
          'relative z-10 w-full max-w-full md:max-w-md lg:max-w-lg min-w-0 box-border m3-glass-elevated text-[var(--md-sys-color-on-surface)] flex flex-col overflow-hidden overflow-x-hidden break-words rounded-[28px] max-h-[calc(100dvh-2rem)] sm:max-h-[90dvh]',
          resolvedMaxWidth
        )}
      >
        {variant === 'sheet' && (
          <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
            <div className="w-10 h-1 rounded-full bg-[var(--md-sys-color-outline-variant)]" />
          </div>
        )}

        {(title || subtitle || icon) && (
          <div className="px-4 sm:px-6 py-4 border-b border-[var(--md-sys-color-outline-variant)]/45 flex items-center justify-between gap-3 shrink-0 min-w-0 w-full max-w-full box-border">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {icon && (
                <div className="w-10 h-10 rounded-[14px] bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
                  {icon}
                </div>
              )}
              <div className="min-w-0 flex-1">
                {title && (
                  <h2 className="m3-title text-base sm:text-lg text-[var(--md-sys-color-on-surface)] truncate">
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('common.close')}
              className="w-10 h-10 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)]/70 flex items-center justify-center text-[var(--md-sys-color-on-surface-variant)] transition-colors cursor-pointer shrink-0 m3-focus-ring"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="flex-1 w-full max-w-full min-w-0 overflow-y-auto overflow-x-hidden break-words custom-scrollbar">
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-6 py-4 border-t border-[var(--md-sys-color-outline-variant)]/45 bg-[var(--md-sys-color-surface-container-low)]/75 shrink-0 w-full max-w-full min-w-0 box-border">
            {footer}
          </div>
        )}
      </motion.div>
    </div>,
    document.documentElement
  );
};
