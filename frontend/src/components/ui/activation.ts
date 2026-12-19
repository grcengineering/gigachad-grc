import type { KeyboardEvent, MouseEvent } from 'react';

// Rows and cards may contain separate links or buttons. Their actions must not
// also activate the parent, including when a keystroke synthesizes a click.
export function isContainerClick(event: MouseEvent<HTMLElement>) {
  if (event.defaultPrevented) return false;
  const control = (event.target as Element).closest(
    'a[href],button,input,select,textarea,label,summary,[contenteditable="true"],[role="button"],[role="link"]'
  );
  return !control || control === event.currentTarget || !event.currentTarget.contains(control);
}

export function activateOnKey(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.target !== event.currentTarget) return;
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if (!event.repeat) event.currentTarget.click();
  }
}
