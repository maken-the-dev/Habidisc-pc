import { createContext, useContext } from 'react';

/**
 * True after the logo splash has dismissed (in root `_layout`).
 * Used to suppress automatic premium prompts during cold start.
 */
export const SplashCompleteContext = createContext(false);

const noop = () => {};

/** Hide the native splash. Call once the first real screen can paint. */
export const FinishSplashContext = createContext<() => void>(noop);

export function useSplashComplete() {
  return useContext(SplashCompleteContext);
}

export function useFinishSplash() {
  return useContext(FinishSplashContext);
}
