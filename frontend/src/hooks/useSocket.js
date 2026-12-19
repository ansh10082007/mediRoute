import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || '').replace(/\/+$/, '');

/**
 * Connects to the MediRoute Socket.IO server using the HTTP-only JWT cookie.
 * Automatically subscribes/unsubscribes event handlers and exposes live connection state.
 */
export function useSocket(handlers = {}, enabled = true) {
  const [connected, setConnected] = useState(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled) {
      setConnected(false);
      return undefined;
    }

    const socket = io(SOCKET_URL || undefined, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 1500,
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    const eventNames = [
      'hospitalAvailabilityUpdated',
      'emergencyCreated',
      'hospitalPreAlert',
      'hospitalAccepted',
      'hospitalDeclined',
      'ambulanceAssigned',
      'ambulanceStatusUpdated',
      'destinationChanged',
      'emergencyCompleted',
      'trafficUpdated',
      'demoReset',
    ];

    eventNames.forEach((event) => {
      socket.on(event, (payload) => {
        if (typeof handlersRef.current?.[event] === 'function') {
          handlersRef.current[event](payload);
        }
      });
    });

    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [enabled]);

  return { connected };
}
