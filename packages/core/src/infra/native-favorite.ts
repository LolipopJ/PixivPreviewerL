import { interceptNetwork } from "#network-interceptor";

export type NativeFavoritePage = Parameters<typeof interceptNetwork>[0];

export type NativeFavoriteButtonMatch =
  | { status: "ready"; button: HTMLElement; favorited: boolean }
  | { status: "conflict"; button: HTMLElement; favorited: boolean };

export interface ResolveNativeFavoriteButtonOptions<
  TScope extends Element = Element,
> {
  target: Element | null | undefined;
  expectedFavorited: boolean;
  findScope: (target: Element) => TScope | null | undefined;
  isExcludedTarget?: (target: Element, scope: TScope) => boolean;
  verifyScope?: (scope: TScope, target: Element) => boolean;
  findButtons: (scope: TScope) => Iterable<Element> | ArrayLike<Element>;
  readState: (button: Element) => boolean | undefined;
}

export interface ClickNativeFavoriteButtonOptions<TResult = void> {
  button: HTMLElement;
  favorited: boolean;
  signal: AbortSignal;
  page?: NativeFavoritePage;
  matchesUrl: (url: string) => boolean;
  matchesBody: (fields: Record<string, unknown>) => boolean;
  confirmPayload: (payload: unknown, url: string) => TResult;
  readState: (button: Element) => boolean | undefined;
  resolveCurrentButton?: () => Element | null | undefined;
  observeTarget?: Node | null;
  observeOptions?: MutationObserverInit;
  ensureSession?: () => void;
  label?: string;
  timeoutMs?: number;
  flipTimeoutMs?: number;
  settleDelayMs?: number;
}

const defaultTimeoutMs = 8_000;
const defaultSettleDelayMs = 50;

function abortError(signal: AbortSignal) {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException("The operation was aborted.", "AbortError");
}

export function isNativeFavoriteButtonEnabled(
  button: Element
): button is HTMLElement {
  if (!button.isConnected) return false;
  if ("disabled" in button && Boolean((button as HTMLButtonElement).disabled)) {
    return false;
  }
  if (button.getAttribute("aria-disabled") === "true") return false;
  return typeof (button as HTMLElement).click === "function";
}

export function resolveNativeFavoriteButton<TScope extends Element = Element>(
  options: ResolveNativeFavoriteButtonOptions<TScope>
): NativeFavoriteButtonMatch | null {
  const {
    target,
    expectedFavorited,
    findScope,
    isExcludedTarget,
    verifyScope,
    findButtons,
    readState,
  } = options;
  if (!target || !target.isConnected) return null;
  const scope = findScope(target);
  if (!scope || !scope.isConnected) return null;
  if (isExcludedTarget?.(target, scope)) return null;
  if (verifyScope && !verifyScope(scope, target)) return null;

  const candidates = Array.from(findButtons(scope));
  if (candidates.length !== 1) return null;
  const button = candidates[0];
  if (!isNativeFavoriteButtonEnabled(button)) return null;
  const favorited = readState(button);
  if (favorited === undefined) return null;

  return {
    status: favorited === expectedFavorited ? "ready" : "conflict",
    button,
    favorited,
  };
}

export async function clickNativeFavoriteButton<TResult = void>(
  options: ClickNativeFavoriteButtonOptions<TResult>
): Promise<TResult> {
  const {
    button,
    favorited,
    signal,
    matchesUrl,
    confirmPayload,
    readState,
    resolveCurrentButton,
    observeTarget,
    observeOptions,
    ensureSession,
    label = "Native favorite",
    timeoutMs = defaultTimeoutMs,
    flipTimeoutMs,
    settleDelayMs = defaultSettleDelayMs,
  } = options;

  ensureSession?.();
  if (signal.aborted) throw abortError(signal);

  const expectedFavorited = favorited;
  const previousFavorited = !favorited;
  const page = options.page ?? (globalThis as unknown as NativeFavoritePage);

  const readCurrentState = (): boolean | undefined => {
    if (button.isConnected) return readState(button);
    const current = resolveCurrentButton?.();
    return current ? readState(current) : undefined;
  };

  if (readCurrentState() !== previousFavorited) {
    throw new Error(
      `${label} native button state no longer matches expected pre-click state.`
    );
  }

  return new Promise<TResult>((resolve, reject) => {
    let settled = false;
    let hasFlipped = false;
    let confirmedResult: { value: TResult } | undefined;
    let flipTimer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    let observer: MutationObserver | undefined;

    const cleanup = () => {
      if (flipTimer !== undefined) clearTimeout(flipTimer);
      if (settleTimer !== undefined) clearTimeout(settleTimer);
      clearTimeout(timeoutTimer);
      observer?.disconnect();
      unsubscribe();
      signal.removeEventListener("abort", onAbort);
    };

    const finishResolve = (value: TResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const finishReject = (error: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error instanceof Error ? error : new Error(String(error)));
    };

    const checkDomState = () => {
      if (settled) return;
      const current = readCurrentState();
      if (current === expectedFavorited) {
        hasFlipped = true;
        if (flipTimer !== undefined) {
          clearTimeout(flipTimer);
          flipTimer = undefined;
        }
        if (confirmedResult) {
          finishResolve(confirmedResult.value);
        }
      } else if (hasFlipped && current === previousFavorited) {
        finishReject(new Error(`${label} rolled back on the page.`));
      } else if (confirmedResult && hasFlipped && current === undefined) {
        finishResolve(confirmedResult.value);
      }
    };

    const onAbort = () => finishReject(abortError(signal));
    signal.addEventListener("abort", onAbort, { once: true });

    if (typeof MutationObserver === "function") {
      const targetNode = observeTarget ?? button;
      try {
        observer = new MutationObserver(checkDomState);
        observer.observe(
          targetNode,
          observeOptions ??
            (targetNode === button
              ? { attributes: true }
              : { attributes: true, subtree: true, childList: true })
        );
      } catch {
        observer = undefined;
      }
    }

    const onResponse = (payload: unknown, url: string) => {
      if (settled) return;
      let result: TResult;
      try {
        result = confirmPayload(payload, url);
      } catch (error) {
        finishReject(error);
        return;
      }
      checkDomState();
      if (settled) return;
      const current = readCurrentState();
      if (
        current === expectedFavorited ||
        (hasFlipped && current === undefined)
      ) {
        finishResolve(result);
        return;
      }
      if (flipTimeoutMs !== undefined) {
        finishReject(new Error(`${label} did not update the native button.`));
        return;
      }
      confirmedResult = { value: result };
      if (settleTimer === undefined) {
        settleTimer = setTimeout(() => {
          checkDomState();
          if (!settled) {
            finishResolve(result);
          }
        }, settleDelayMs);
      }
    };
    const unsubscribe = interceptNetwork(
      page,
      matchesUrl,
      onResponse,
      options.matchesBody
    );

    const timeoutTimer = setTimeout(() => {
      finishReject(new Error(`${label} timed out.`));
    }, timeoutMs);

    if (flipTimeoutMs !== undefined) {
      flipTimer = setTimeout(() => {
        checkDomState();
        if (!settled && !hasFlipped) {
          finishReject(new Error(`${label} native button did not respond.`));
        }
      }, flipTimeoutMs);
    }

    try {
      button.click();
    } catch (error) {
      finishReject(error);
      return;
    }

    checkDomState();
  });
}
