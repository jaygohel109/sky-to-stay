/** Small DOM helpers for component tests. */

export function query<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`No element matches "${selector}"`);
  return element;
}

/** Sets an input's value and dispatches the events Angular forms listen to. */
export function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export function blur(element: HTMLElement): void {
  element.dispatchEvent(new Event('blur'));
  element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
}

export function pressKey(element: HTMLElement, key: string): void {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

export function buttonByText(root: ParentNode, text: string | RegExp): HTMLButtonElement {
  const match = Array.from(root.querySelectorAll('button')).find((button) =>
    typeof text === 'string'
      ? button.textContent?.trim() === text
      : text.test(button.textContent ?? ''),
  );
  if (!match) throw new Error(`No button with text ${String(text)}`);
  return match;
}

/** Resolves after pending promises and timers queued so far have run. */
export function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

/** jsdom does not implement <dialog> modality; a minimal stand-in is enough for these tests. */
export function stubDialogElement(): void {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
}

export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
