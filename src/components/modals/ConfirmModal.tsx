import { AlertCircle } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { M3Button, M3Dialog } from '../m3/M3Primitives';

interface ConfirmModalProps {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDestructive?: boolean;
}

export default function ConfirmModal({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  isDestructive = true,
}: ConfirmModalProps) {
  const { t } = useLanguage();

  return (
    <M3Dialog
      isOpen={true}
      onClose={onCancel}
      title={title}
      icon={<AlertCircle className="w-5 h-5" />}
      zIndexClass="z-[100010]"
      maxWidthClass="max-w-sm"
      footer={
        <div className="flex justify-end gap-2.5">
          <M3Button variant="text" onClick={onCancel}>
            {t('common.cancel')}
          </M3Button>
          <M3Button variant={isDestructive ? 'destructive' : 'filled'} onClick={onConfirm}>
            {confirmLabel}
          </M3Button>
        </div>
      }
    >
      <div className="p-6">
        <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] font-medium leading-relaxed">
          {message}
        </p>
      </div>
    </M3Dialog>
  );
}
