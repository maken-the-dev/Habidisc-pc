export type WidgetAction = 'habit' | 'todo' | 'list' | 'flow';

let pending: WidgetAction | null = null;
const listeners = new Set<(action: WidgetAction) => void>();

export function emitWidgetAction(action: WidgetAction) {
  if (listeners.size === 0) {
    pending = action;
    return;
  }
  pending = null;
  listeners.forEach((listener) => listener(action));
}

export function consumeWidgetAction(): WidgetAction | null {
  const action = pending;
  pending = null;
  return action;
}

export function subscribeWidgetAction(listener: (action: WidgetAction) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
