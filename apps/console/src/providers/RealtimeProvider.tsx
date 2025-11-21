'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

interface RealtimeEvent {
  type: 'workflow' | 'vault' | 'apisix' | 'device';
  data: any;
  timestamp: number;
}

interface RealtimeContextType {
  events: RealtimeEvent[];
  isConnected: boolean;
  subscribe: (eventType: string, callback: (data: any) => void) => void;
  unsubscribe: (eventType: string) => void;
}

const RealtimeContext = createContext<RealtimeContextType | undefined>(undefined);

export const useRealtime = () => {
  const context = useContext(RealtimeContext);
  if (!context) {
    throw new Error('useRealtime must be used within a RealtimeProvider');
  }
  return context;
};

interface RealtimeProviderProps {
  children: React.ReactNode;
}

export const RealtimeProvider: React.FC<RealtimeProviderProps> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [events, setEvents] = useState<RealtimeEvent[]>([]);
  const [callbacks, setCallbacks] = useState<Record<string, (data: any) => void>>({});

  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_REALTIME_URL || 'ws://localhost:3001';

    const newSocket = io(socketUrl, {
      transports: ['websocket'],
      upgrade: false,
    });

    newSocket.on('connect', () => {
      setIsConnected(true);
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
    });

    // Listen for different event types
    const eventTypes = ['workflow', 'vault', 'apisix', 'device'];

    eventTypes.forEach((type) => {
      newSocket.on(type, (data: any) => {
        const event: RealtimeEvent = {
          type: type as any,
          data,
          timestamp: Date.now(),
        };

        setEvents((prev) => [event, ...prev.slice(0, 99)]); // Keep last 100 events

        // Call registered callbacks
        if (callbacks[type]) {
          callbacks[type](data);
        }
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, []);

  const subscribe = (eventType: string, callback: (data: any) => void) => {
    setCallbacks((prev) => ({
      ...prev,
      [eventType]: callback,
    }));
  };

  const unsubscribe = (eventType: string) => {
    setCallbacks((prev) => {
      const newCallbacks = { ...prev };
      delete newCallbacks[eventType];
      return newCallbacks;
    });
  };

  const value: RealtimeContextType = {
    events,
    isConnected,
    subscribe,
    unsubscribe,
  };

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
};