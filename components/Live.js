'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

// Reloads the page data every few seconds, so rounds move on without a manual refresh.
export function AutoRefresh({ ms = 5000 }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), ms);
    return () => clearInterval(t);
  }, [router, ms]);
  return null;
}

// m:ss left until the given time (epoch ms).
export function Countdown({ until }) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return <span>–</span>;
  const s = Math.max(0, Math.ceil((until - now) / 1000));
  return <span>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>;
}
