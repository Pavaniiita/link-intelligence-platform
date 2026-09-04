import { useQuery } from '@tanstack/react-query';
import { useEffect, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';
import { analyticsApi } from '../services/api.js';

const isProd = import.meta.env.PROD;
const WS_URL = import.meta.env.VITE_WS_URL || (isProd ? 'https://link-api-gateway.onrender.com' : 'http://localhost:3003');

/**
 * Fetches analytics dashboard summary (total clicks, top links).
 */
export function useDashboardAnalytics() {
  return useQuery({
    queryKey: ['analytics', 'dashboard'],
    queryFn: () => analyticsApi.dashboard().then((r) => r.data),
    refetchInterval: 30_000,
  });
}

/**
 * Fetches aggregated analytics for a specific link.
 */
export function useLinkAnalytics(linkId) {
  return useQuery({
    queryKey: ['analytics', 'link', linkId],
    queryFn: () => analyticsApi.getLinkAnalytics(linkId).then((r) => r.data),
    enabled: !!linkId,
    refetchInterval: 60_000,
  });
}

/**
 * Fetches time-series click data for a link.
 */
export function useTimeSeries(linkId, period = '7d', granularity = 'daily') {
  return useQuery({
    queryKey: ['analytics', 'timeseries', linkId, period, granularity],
    queryFn: () => analyticsApi.getTimeSeries(linkId, { period, granularity }).then((r) => r.data),
    enabled: !!linkId,
  });
}

/**
 * WebSocket hook for real-time analytics updates on a specific link.
 * Subscribes to the link's room and calls onUpdate on every analytics-update event.
 *
 * @param {number|string} linkId
 * @param {function} onUpdate - callback receiving real-time analytics data
 * @returns {{ connected: boolean }}
 */
export function useLiveAnalytics(linkId, onUpdate) {
  const socketRef = useRef(null);
  const connectedRef = useRef(false);

  useEffect(() => {
    if (!linkId) return;

    const token = localStorage.getItem('accessToken');
    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      connectedRef.current = true;
      socket.emit('subscribe-link', linkId);
    });

    socket.on('analytics-update', (data) => {
      if (data.linkId === Number(linkId)) {
        onUpdate(data);
      }
    });

    socket.on('disconnect', () => {
      connectedRef.current = false;
    });

    socket.on('connect_error', (err) => {
      console.warn('[ws] Connection error:', err.message);
    });

    return () => {
      socket.emit('unsubscribe-link', linkId);
      socket.disconnect();
    };
  }, [linkId, onUpdate]);

  return { connected: connectedRef.current };
}
