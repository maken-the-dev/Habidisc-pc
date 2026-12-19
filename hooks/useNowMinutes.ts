import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { minutesFromMidnight } from '../utils/routineHelpers';

/** Minutes since midnight. Restarts after the screen turns back on, when JS timers were frozen. */
export function useNowMinutes() {
  const [minutes, setMinutes] = useState(() => minutesFromMidnight());

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const tick = () => setMinutes(minutesFromMidnight());
    const start = () => {
      tick();
      if (timer) clearInterval(timer);
      timer = setInterval(tick, 15000);
    };
    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    };

    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else stop();
    });

    return () => {
      stop();
      subscription.remove();
    };
  }, []);

  return minutes;
}
