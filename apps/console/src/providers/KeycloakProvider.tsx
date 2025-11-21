'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { keycloakAdapter } from '@/lib/keycloak';

interface KeycloakContextType {
  authenticated: boolean;
  user: any;
  roles: string[];
  login: () => Promise<void>;
  logout: () => Promise<void>;
  token: string | undefined;
  loading: boolean;
}

const KeycloakContext = createContext<KeycloakContextType | undefined>(undefined);

export const useKeycloak = () => {
  const context = useContext(KeycloakContext);
  if (!context) {
    throw new Error('useKeycloak must be used within a KeycloakProvider');
  }
  return context;
};

interface KeycloakProviderProps {
  children: React.ReactNode;
}

export const KeycloakProvider: React.FC<KeycloakProviderProps> = ({ children }) => {
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [token, setToken] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initKeycloak = async () => {
      try {
        const keycloak = await keycloakAdapter.init();

        setAuthenticated(keycloak.authenticated || false);
        setToken(keycloak.token);
        setRoles(keycloakAdapter.roles);

        if (keycloak.authenticated) {
          const userInfo = await keycloakAdapter.loadUserInfo();
          setUser(userInfo);
        }

        setLoading(false);

        // Listen for auth events
        keycloak.onAuthSuccess = () => {
          setAuthenticated(true);
          setToken(keycloak.token);
          setRoles(keycloakAdapter.roles);
          keycloakAdapter.loadUserInfo().then(setUser);
        };

        keycloak.onAuthLogout = () => {
          setAuthenticated(false);
          setUser(null);
          setRoles([]);
          setToken(undefined);
        };

        keycloak.onTokenExpired = () => {
          keycloak.updateToken(70).then(() => {
            setToken(keycloak.token);
          }).catch(() => {
            keycloak.login();
          });
        };

      } catch (error) {
        console.error('Failed to initialize Keycloak:', error);
      }
    };

    initKeycloak();
  }, []);

  const login = async () => {
    await keycloakAdapter.login();
  };

  const logout = async () => {
    await keycloakAdapter.logout();
  };

  const value: KeycloakContextType = {
    authenticated,
    user,
    roles,
    login,
    logout,
    token,
    loading,
  };

  return (
    <KeycloakContext.Provider value={value}>
      {children}
    </KeycloakContext.Provider>
  );
};