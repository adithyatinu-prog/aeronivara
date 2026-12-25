import { useEffect, useRef, useState } from 'react';
import type { LiveStatePacket } from '../types/aeronivara';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export function useTelemetrySocket(onPacket: (packet: LiveStatePacket) => void) {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [lastError, setLastError] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const onPacketRef = useRef(onPacket);
  onPacketRef.current = onPacket;

  useEffect(() => {
    let active = true;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (!active) return;
      // Prevent duplicate sockets
      if (wsRef.current && wsRef.current.readyState <= WebSocket.OPEN) {
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/telemetry`;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        if (!active) return;
        setConnectionState('connected');
        setLastError(null);
      };

      socket.onmessage = (event) => {
        if (!active) return;
        try {
          const parsed = JSON.parse(event.data) as LiveStatePacket;
          onPacketRef.current(parsed);
        } catch {
          setLastError('Malformed telemetry packet received.');
        }
      };

      socket.onerror = () => {
        if (!active) return;
        setLastError('WebSocket connection error.');
      };

      socket.onclose = () => {
        wsRef.current = null;
        if (!active) return;
        setConnectionState('reconnecting');
        reconnectTimer = window.setTimeout(connect, 2000);
      };
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  return { connectionState, lastError };
}
