'use client';

import { useEffect, useRef } from 'react';
import { authHeaders } from './actions';
import { apiUrl } from '@/lib/apiConfig';

export interface TerminalEvent {
  type: string;
  studentId?: string;
  studentName?: string;
  tokenNumber?: string;
  session?: string;
  message?: string;
  mode?: 'token' | 'intake';
  [key: string]: unknown;
}

/**
 * Live feed of scans made on phones. Reads the server-sent-event stream with fetch so the
 * sign-in token can be sent (EventSource cannot set headers), and reconnects if it drops.
 */
export function useTerminalStream(onEvent: (event: TerminalEvent) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;

    const connect = async () => {
      try {
        const response = await fetch(apiUrl('/api/tokens/terminal-stream'), { headers: authHeaders(), signal: controller.signal });
        if (!response.ok || !response.body) throw new Error(`stream ${response.status}`);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          for (const frame of frames) {
            const data = frame
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trim())
              .join('');
            if (!data) continue;
            try {
              handler.current(JSON.parse(data) as TerminalEvent);
            } catch {
              /* ignore malformed frame */
            }
          }
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (!controller.signal.aborted) retry = setTimeout(connect, 3000);
    };

    void connect();
    return () => {
      controller.abort();
      if (retry) clearTimeout(retry);
    };
  }, []);
}
