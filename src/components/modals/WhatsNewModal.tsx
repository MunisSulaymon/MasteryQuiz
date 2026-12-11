import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Sparkles, ArrowRight, Wrench, Rocket, Zap, WifiOff } from 'lucide-react';
import {
  isNewsItemUnread,
  markNewsAsSeen,
  NewsCategory,
  NewsItem,
  useLatestNews,
} from '../../services/newsService';
import { useLanguage } from '../../context/LanguageContext';
import { triggerFeedback } from '../../services/dataService';
import { M3Button, M3Dialog } from '../m3/M3Primitives';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_META: Record<
  NewsCategory,
  { labelKey: 'whatsNew.catFeature' | 'whatsNew.catImprovement' | 'whatsNew.catFix'; className: string }
> = {
  feature: {
    labelKey: 'whatsNew.catFeature',
    className:
      'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  },
  improvement: {
    labelKey: 'whatsNew.catImprovement',
    className:
      'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]',
  },
  fix: {
    labelKey: 'whatsNew.catFix',
    className:
      'bg-[var(--md-sys-color-tertiary-container,var(--md-sys-color-surface-container-high))] text-[var(--md-sys-color-on-surface)]',
  },
};

function CategoryIcon({ category }: { category: NewsCategory }) {
  if (category === 'fix') return <Wrench className="w-3.5 h-3.5 shrink-0" />;
  if (category === 'improvement') return <Zap className="w-3.5 h-3.5 shrink-0" />;
  return <Rocket className="w-3.5 h-3.5 shrink-0" />;
}

const NewsArticleRow = React.memo(function NewsArticleRow({
  item,
  isNew,
  language,
  catLabel,
  newTag,
  catClassName,
}: {
  item: NewsItem;
  isNew: boolean;
  language: 'uz' | 'en';
  catLabel: string;
  newTag: string;
  catClassName: string;
}) {
  const title = item.title[language] || item.title.en || item.title.uz;
  const summary = item.summary[language] || item.summary.en || item.summary.uz;

  return (
    <article
      className={`p-4 sm:px-6 sm:py-5 space-y-2 min-w-0 break-words transition-colors ${
        isNew
          ? 'bg-[color-mix(in_srgb,var(--md-sys-color-primary-container)_22%,transparent)]'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${catClassName}`}
        >
          <CategoryIcon category={item.category} />
          {catLabel}
        </span>
        <span aria-hidden="true">·</span>
        <span>{item.date}</span>
        {isNew && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[var(--md-sys-color-primary)] font-bold">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--md-sys-color-primary)]" />
              {newTag}
            </span>
          </>
        )}
      </div>

      <h3 className="m3-title text-base text-[var(--md-sys-color-on-surface)] break-words wrap-anywhere">
        {title}
      </h3>

      <p className="text-sm text-[var(--md-sys-color-on-surface-variant)] leading-relaxed break-words wrap-anywhere">
        {summary}
      </p>
    </article>
  );
});

const WhatsNewModal = React.memo(function WhatsNewModal({
  isOpen,
  onClose,
}: WhatsNewModalProps) {
  const { language, t } = useLanguage();
  const { items, lastSeenId, unreadCount, isFromCache } = useLatestNews();

  // Capture lastSeenId when modal opens so highlighted "New" rows remain visible until dismissed
  const sessionSeenIdRef = useRef<string | null>(lastSeenId);
  useEffect(() => {
    if (isOpen) {
      sessionSeenIdRef.current = lastSeenId;
    }
  }, [isOpen, lastSeenId]);

  const effectiveSeenId = isOpen ? sessionSeenIdRef.current : lastSeenId;
  const visibleItems = useMemo(() => items.slice(0, 15), [items]);

  const handleDismiss = useCallback(() => {
    triggerFeedback('click');
    if (items[0]?.id) {
      markNewsAsSeen(items[0].id);
    }
    onClose();
  }, [items, onClose]);

  return (
    <M3Dialog
      isOpen={isOpen}
      onClose={handleDismiss}
      variant="sheet"
      title={t('whatsNew.modalTitle')}
      subtitle={
        unreadCount > 0
          ? `${t('whatsNew.unreadBadge', { count: unreadCount })} · ${t('whatsNew.subtitle')}`
          : t('whatsNew.subtitle')
      }
      icon={<Sparkles className="w-5 h-5" />}
      maxWidthClass="max-w-xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
          {isFromCache ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <WifiOff className="w-3.5 h-3.5 shrink-0" />
              {t('whatsNew.offlineFallback')}
            </span>
          ) : (
            <span />
          )}
          <M3Button
            variant="filled"
            size="lg"
            onClick={handleDismiss}
            icon={<ArrowRight className="w-4 h-4" />}
            className="w-full sm:w-auto"
          >
            {t('whatsNew.dismissBtn')}
          </M3Button>
        </div>
      }
    >
      <div className="divide-y divide-[var(--md-sys-color-outline-variant)]/45 w-full max-w-full min-w-0">
        {visibleItems.map((item, idx) => {
          const meta = CATEGORY_META[item.category] || CATEGORY_META.improvement;
          const isNew = isNewsItemUnread(idx, visibleItems, effectiveSeenId);
          return (
            <NewsArticleRow
              key={item.id}
              item={item}
              isNew={isNew}
              language={language}
              catLabel={t(meta.labelKey)}
              newTag={t('whatsNew.latestTag')}
              catClassName={meta.className}
            />
          );
        })}
      </div>
    </M3Dialog>
  );
});

export default WhatsNewModal;
