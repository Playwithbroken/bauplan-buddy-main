import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { User, Session } from '@supabase/supabase-js';
import { resolveTrustedApplicationRole, resolveTrustedOrganizationId } from '@/domain/authSecurity';
import { AUTH_TRANSPORT_TIMEOUT_MESSAGE } from '@/domain/authSessionBoundary';

export interface SupabaseAuthUser {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';
  avatar?: string;
  user_metadata?: {
    organizationId?: string;
    [key: string]: unknown;
  };
}

export const mapSupabaseAuthUser = (source: User): SupabaseAuthUser => {
  const organizationId = resolveTrustedOrganizationId(source.app_metadata);
  return {
    id: source.id,
    email: source.email ?? '',
    name: source.user_metadata?.name || source.email?.split('@')[0] || 'Benutzer',
    role: resolveTrustedApplicationRole(source.app_metadata?.role),
    avatar: source.user_metadata?.avatar_url,
    user_metadata: organizationId ? { organizationId } : undefined,
  };
};

class SupabaseAuthService {
  private static instance: SupabaseAuthService;

  static getInstance(): SupabaseAuthService {
    if (!SupabaseAuthService.instance) {
      SupabaseAuthService.instance = new SupabaseAuthService();
    }
    return SupabaseAuthService.instance;
  }

  /**
   * Check if Supabase is available
   */
  isAvailable(): boolean {
    return isSupabaseConfigured;
  }

  /**
   * Sign up a new user
   */
  async signUp(email: string, password: string, metadata?: { name?: string }): Promise<{ user: SupabaseAuthUser | null; error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { user: null, error: new Error('Supabase not configured') };
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: metadata?.name || email.split('@')[0],
            role: 'USER',
          },
        },
      });

      if (error) {
        return { user: null, error };
      }

      if (!data.user) {
        return { user: null, error: new Error('No user returned') };
      }

      const user = mapSupabaseAuthUser(data.user);

      return { user, error: null };
    } catch (error) {
      return { user: null, error: error as Error };
    }
  }

  /**
   * Sign in with email and password
   */
  async signIn(email: string, password: string): Promise<{ user: SupabaseAuthUser | null; session: Session | null; error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { user: null, session: null, error: new Error('Supabase not configured') };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        const visibleError = error.name === 'AuthRetryableFetchError'
          ? new Error(error.message === AUTH_TRANSPORT_TIMEOUT_MESSAGE ? error.message : 'Der Anmeldedienst ist gerade nicht erreichbar. Bitte die Verbindung prüfen und erneut versuchen.')
          : error;
        return { user: null, session: null, error: visibleError };
      }

      if (!data.user) {
        return { user: null, session: null, error: new Error('No user returned') };
      }

      const user = mapSupabaseAuthUser(data.user);

      return { user, session: data.session, error: null };
    } catch (error) {
      return { user: null, session: null, error: error as Error };
    }
  }

  /**
   * Sign out
   */
  async signOut(): Promise<{ error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { error: new Error('Supabase not configured') };
    }

    try {
      const { error } = await supabase.auth.signOut();
      return { error };
    } catch (error) {
      return { error: error as Error };
    }
  }

  /**
   * Get current session
   */
  async getSession(): Promise<{ session: Session | null; error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { session: null, error: new Error('Supabase not configured') };
    }

    try {
      const { data, error } = await supabase.auth.getSession();
      return { session: data.session, error };
    } catch (error) {
      return { session: null, error: error as Error };
    }
  }

  /**
   * Get current user
   */
  async getCurrentUser(): Promise<{ user: SupabaseAuthUser | null; error: Error | null }> {
    const { session, error } = await this.getSession();

    if (error || !session) {
      return { user: null, error };
    }

    const user = mapSupabaseAuthUser(session.user);

    return { user, error: null };
  }

  /**
   * Update user profile
   */
  async updateProfile(updates: { name?: string; avatar?: string }): Promise<{ error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { error: new Error('Supabase not configured') };
    }

    try {
      const { error } = await supabase.auth.updateUser({
        data: updates,
      });

      return { error };
    } catch (error) {
      return { error: error as Error };
    }
  }

  /**
   * Reset password
   */
  async resetPassword(email: string): Promise<{ error: Error | null }> {
    if (!isSupabaseConfigured) {
      return { error: new Error('Supabase not configured') };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/reset-password`,
      });

      return { error };
    } catch (error) {
      return { error: error as Error };
    }
  }

  /**
   * Listen to auth state changes
   */
  onAuthStateChange(callback: (event: string, session: Session | null) => void) {
    if (!isSupabaseConfigured) {
      return { data: { subscription: { unsubscribe: () => {} } } };
    }

    return supabase.auth.onAuthStateChange(callback);
  }
}

export default SupabaseAuthService;
