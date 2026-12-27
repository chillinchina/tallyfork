import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Link2, Mail, RefreshCw, Share2 } from 'lucide-react';
import type { SharePayload } from '../../shared/types';
import { createShare } from '../lib/api';
import { buildShareText } from '../lib/share';
import { money, pluralize } from '../lib/format';
import { DataBadge, Sheet, Spinner, StoreTile, cx } from './Ui';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

type LinkState =
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error'; message: string };

export function ShareSheet({
  open,
  onClose,
  payload,
}: {
  open: boolean;
  onClose: () => void;
  payload: SharePayload;
}) {
  const payloadRef = useRef(payload);
  payloadRef.current = payload;
  const [linkState, setLinkState] = useState<LinkState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState<'link' | 'text' | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(null);
      setCopyError(null);
      return;
    }
    let cancelled = false;
    setLinkState({ status: 'loading' });
    setCopied(null);
    setCopyError(null);
    createShare(payloadRef.current)
      .then((created) => {
        if (cancelled) return;
        const url = new URL(created.url, window.location.origin).toString();
        setLinkState({ status: 'ready', url });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLinkState({
          status: 'error',
          message: error instanceof Error ? error.message : 'Could not create the link. Try again.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [open, attempt]);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2200);
    return () => window.clearTimeout(id);
  }, [copied]);

  const shareUrl = linkState.status === 'ready' ? linkState.url : '';
  const shareText = buildShareText(payload);
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async (kind: 'link' | 'text', value: string) => {
    setCopyError(null);
    const ok = await copyText(value);
    if (ok) setCopied(kind);
    else setCopyError(kind === 'link' ? 'Copy failed. Select the link and copy it by hand.' : 'Copy failed. Your browser blocked clipboard access.');
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: payload.title,
        text: `Tallyfork grocery list · ${money(payload.total)}`,
        ...(shareUrl ? { url: shareUrl } : {}),
      });
    } catch {
      // The user closed the share sheet.
    }
  };

  const itemWord = pluralize(payload.itemCount, 'item');
  const storeCount = payload.stores.length;
  const mailBody = shareUrl ? `${shareText}\n\nView the list: ${shareUrl}` : shareText;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow="Share the list"
      title="Send your grocery list"
      size="md"
      footer={
        <button type="button" className="btn btn--primary btn--block" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="share-summary">
        <div className="share-summary-top">
          <div>
            <strong>{money(payload.total)}</strong>
            <span>
              {payload.itemCount} {itemWord} across {storeCount} {pluralize(storeCount, 'store')}
            </span>
          </div>
          <DataBadge mode={payload.dataMode} />
        </div>
        <div className="share-stores">
          {payload.stores.map((store) => (
            <span key={store.storeId} className="share-store-chip">
              <StoreTile storeId={store.storeId} size="xs" />
              {store.name}
            </span>
          ))}
        </div>
        {payload.checkedCount > 0 ? (
          <p className="share-checked-note">
            {payload.checkedCount} of {payload.itemCount} {itemWord} checked off on this snapshot.
          </p>
        ) : null}
      </div>

      <section className="share-block" aria-labelledby="share-link-title">
        <h3 id="share-link-title" className="subhead">
          <Link2 size={17} aria-hidden="true" />
          Read-only link
        </h3>
        {linkState.status === 'loading' ? (
          <div className="share-link-box share-link-box--loading">
            <Spinner />
            <span>Creating your link…</span>
          </div>
        ) : linkState.status === 'ready' ? (
          <>
            <div className="share-link-row">
              <input
                readOnly
                value={linkState.url}
                aria-label="Share link"
                onFocus={(event) => event.currentTarget.select()}
              />
              <button
                type="button"
                className={cx('btn btn--ink btn--small', copied === 'link' && 'is-copied')}
                onClick={() => handleCopy('link', linkState.url)}
              >
                {copied === 'link' ? <Check size={15} /> : <Copy size={15} />}
                {copied === 'link' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="field-help">
              A snapshot of this list. Anyone with the link can view it, and check-offs do not sync later.{' '}
              <a href={linkState.url} target="_blank" rel="noreferrer" className="inline-link">
                Preview <ExternalLink size={12} aria-hidden="true" />
              </a>
            </p>
          </>
        ) : (
          <div className="share-error" role="alert">
            <p>{linkState.message}</p>
            <button type="button" className="btn btn--small btn--ghost" onClick={() => setAttempt((value) => value + 1)}>
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        )}
        {copyError ? (
          <p className="share-error-text" role="alert">
            {copyError}
          </p>
        ) : null}
      </section>

      <section className="share-block" aria-labelledby="share-text-title">
        <h3 id="share-text-title" className="subhead">
          <Share2 size={17} aria-hidden="true" />
          Or send the list as text
        </h3>
        <div className="share-actions">
          <button type="button" className="btn btn--ghost" onClick={() => handleCopy('text', shareText)}>
            {copied === 'text' ? <Check size={16} /> : <Copy size={16} />}
            {copied === 'text' ? 'Copied list' : 'Copy list as text'}
          </button>
          {canNativeShare ? (
            <button type="button" className="btn btn--ghost" onClick={handleNativeShare}>
              <Share2 size={16} />
              Share…
            </button>
          ) : null}
          <a className="btn btn--ghost" href={`mailto:?subject=${encodeURIComponent(payload.title)}&body=${encodeURIComponent(mailBody)}`}>
            <Mail size={16} />
            Email list
          </a>
        </div>
        <p className="field-help">The text includes stores, sections, package sizes, prices, and your check-offs.</p>
      </section>
    </Sheet>
  );
}
