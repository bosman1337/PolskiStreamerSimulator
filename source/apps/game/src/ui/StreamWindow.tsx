import type { ReactNode } from 'react';
import { cx } from './cx';

export type LiveBadgeProps = {
  /** Between streams the badge says OFFLINE. */
  offline?: boolean;
  /** Replaces the word of the badge, e.g. PRZED STREAMEM before the stream starts. */
  label?: string;
};

/** The badge in the top bar: NA ŻYWO during a stream, OFFLINE between them. */
export function LiveBadge({ offline = false, label }: LiveBadgeProps) {
  return (
    <span className={cx('pss-live', offline && 'pss-live--off')}>
      {label ?? (offline ? 'OFFLINE' : 'NA ŻYWO')}
    </span>
  );
}

export type StreamWindowProps = {
  /** The text of the event on the stream. It sits in a paragraph, so inline content only. */
  children: ReactNode;
  /** The offline look has no camera picture and centres the text. */
  offline?: boolean;
  /**
   * Decoration that belongs to a theme (a sticker, a sponsor strip). It carries no
   * game information, so it is hidden from assistive technology.
   */
  decoration?: ReactNode;
};

/** The stream window: the camera picture and the text of what happens. */
export function StreamWindow({
  children,
  offline = false,
  decoration,
}: StreamWindowProps) {
  return (
    <div className={cx('pss-stage', offline && 'pss-stage--offline')}>
      {!offline && <div className="pss-cam" aria-hidden="true" />}
      <p className="pss-alert">{children}</p>
      {decoration && <div aria-hidden="true">{decoration}</div>}
    </div>
  );
}
