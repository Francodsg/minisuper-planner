import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { checkServer, supabase } from './supabase';

interface AuthState {
  session: Session | null;
  loading: boolean;
  /** Mensaje si el servidor de Supabase no responde (p. ej. proyecto pausado). */
  serverProblem: string | null;
  retry: () => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverProblem, setServerProblem] = useState<string | null>(null);

  const start = useCallback(() => {
    setLoading(true);
    setServerProblem(null);
    const health = checkServer();
    withTimeout(supabase.auth.getSession(), 12000)
      .then(({ data }) => setSession(data.session))
      .catch(() => setSession(null))
      .finally(async () => {
        setServerProblem(await health);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    start();
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [start]);

  return (
    <Ctx.Provider value={{ session, loading, serverProblem, retry: start, signOut: async () => { await supabase.auth.signOut(); } }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fuera de AuthProvider');
  return v;
}
