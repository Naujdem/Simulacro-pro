import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { flushPending } from '@/features/offline/snapshot';
import { setProgressUser } from '@/features/practice/progress';
import { startProgressSync, syncProgress } from '@/features/practice/progressSync';

// Sin internet, Supabase tarda en intentar renovar la sesión y luego dice que no hay: mientras tanto se usa la
// guardada en el dispositivo (Supabase la borra él mismo si de verdad deja de ser válida).
function storedSession(): Session | null {
  try {
    const key = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
    return key ? (JSON.parse(localStorage.getItem(key)!) as Session) : null;
  } catch {
    return null;
  }
}

function remember(s: Session | null) {
  try {
    if (s) localStorage.setItem('simulapro:user', s.user.id);
  } catch {
    /* sin almacenamiento */
  }
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const saved = storedSession();
    if (saved) {
      remember(saved);
      setProgressUser(saved.user.id);
      setSession(saved);
      setLoading(false); // se entra de una vez, sin esperar a la red
    }
    supabase.auth.getSession().then(({ data: fresh }) => {
      const data = { session: fresh.session ?? storedSession() };
      remember(data.session);
      setProgressUser(data.session?.user.id); // el avance guardado en el dispositivo es de cada usuario
      startProgressSync();
      void syncProgress();
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, changed) => {
      const s = changed ?? (event === 'SIGNED_OUT' ? null : storedSession());
      remember(s);
      setProgressUser(s?.user.id);
      if (s) void syncProgress();
      setSession(s);
    });
    // Al volver a la app (o a la pestaña) trae el avance que hayas dejado en otro dispositivo
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncProgress();
    };
    document.addEventListener('visibilitychange', onVisible);
    const onOnline = () => void flushPending().catch(() => {});
    window.addEventListener('online', onOnline);
    onOnline();
    return () => {
      sub.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return { session, loading };
}
