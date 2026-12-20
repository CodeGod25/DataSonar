import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAccessToken } from '@/lib/gateway';

export interface AnomalyEvent {
  id: string;
  sourceId: string;
  message: string;
  timestamp?: string;
  detectedAt?: string;
  severity: number | string;
  anomalyType: string;
}

export function useRealtimeAlerts() {
  const [alerts, setAlerts] = useState<AnomalyEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL;
    let ws: WebSocket | undefined;

    if (!wsUrl) {
      return;
    }

    try {
      const token = getAccessToken();
      const url = new URL(wsUrl);
      if (token) {
        url.searchParams.set('token', token);
      }
      ws = new WebSocket(url.toString());

      ws.onopen = () => {
        setConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'new-anomaly' || data.type === 'new-alert' || data.type === 'quality-update') {
            setAlerts((prev) => [data.payload, ...prev].slice(0, 50));

            if (data.type === 'new-alert' || data.type === 'alert-updated') {
              queryClient.invalidateQueries({ queryKey: ['alerts'] });
            }
            if (data.type === 'new-anomaly' || data.type === 'quality-update') {
              queryClient.invalidateQueries({ queryKey: ['overview'] });
              queryClient.invalidateQueries({ queryKey: ['pipelines'] });
            }
          }
        } catch (e) {
          console.error('Failed to parse WS message', e);
        }
      };

      ws.onclose = () => {
        setConnected(false);
      };

      ws.onerror = () => {
        setConnected(false);
      };
    } catch (err) {
      console.error('Failed to connect to WS', err);
    }

    return () => {
      if (ws) ws.close();
    };
  }, [queryClient]);

  return { alerts, connected };
}
