import { useCallback, useEffect, useRef, useState } from 'react';
import { claimPairing, createPairing, setDeviceToken, type PairingTicket } from '../utils/devicePair';

export function remainingLabel(expiresAt: string) {
  const ms = Math.max(0, Date.parse(expiresAt) - Date.now());
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function useDevicePairing(onLinked: () => void) {
  const [ticket, setTicket] = useState<PairingTicket | null>(null);
  const [status, setStatus] = useState('Preparing a code');
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const linking = useRef(false);
  const claiming = useRef(false);
  const refreshing = useRef(false);

  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    linking.current = false;
    setError(null);
    setStatus('Preparing a code');
    try {
      const next = await createPairing();
      setTicket(next);
      setStatus('Waiting for your phone');
    } catch {
      setTicket(null);
      setError('Could not create a code');
      setStatus('Code unavailable');
    } finally {
      refreshing.current = false;
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!ticket) return;
    if (Date.parse(ticket.expiresAt) <= now) {
      refresh().catch(() => {});
    }
  }, [ticket, now, refresh]);

  useEffect(() => {
    if (!ticket) return;
    let cancelled = false;
    const check = () => {
      if (cancelled || linking.current || claiming.current) return;
      claiming.current = true;
      claimPairing(ticket.code, ticket.secret)
        .then(async (result) => {
          if (cancelled || linking.current) return;
          if (result.status !== 'linked' || !result.token) return;
          linking.current = true;
          setStatus('Linked');
          await setDeviceToken(result.token);
          onLinked();
        })
        .catch((err) => {
          if (cancelled || linking.current) return;
          const message = err instanceof Error ? err.message : '';
          if (/expired/i.test(message)) {
            refresh().catch(() => {});
          }
        })
        .finally(() => {
          claiming.current = false;
        });
    };
    check();
    const poll = setInterval(check, 1500);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [ticket, onLinked, refresh]);

  const expired = ticket ? Date.parse(ticket.expiresAt) <= now : false;

  return { ticket, status, error, expired, refresh };
}
