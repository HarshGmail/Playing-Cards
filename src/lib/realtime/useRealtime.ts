import { useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { realtimeSocket } from './socketClient';
import { MATCH_TOPICS, USER_TOPICS, type ServerFrame } from './protocol';
import { invalidationsForServerFrame } from './topics';

function invalidateForFrame(queryClient: QueryClient, frame: ServerFrame): void {
  for (const { queryKey, exact } of invalidationsForServerFrame(frame)) {
    void queryClient.invalidateQueries({ queryKey, exact });
  }
}

export function useRealtimeMatch(matchId: string): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    const releaseRoom = realtimeSocket.retain({ kind: 'match', matchId });
    const stopListening = realtimeSocket.addListener((frame) => {
      if (!('matchId' in frame) || frame.matchId !== matchId) return;
      invalidateForFrame(queryClient, frame);
    });
    const stopReconnecting = realtimeSocket.addReconnectListener(() =>
      invalidateForFrame(queryClient, {
        type: 'changed',
        matchId,
        topics: [...MATCH_TOPICS],
      })
    );
    return () => {
      stopReconnecting();
      stopListening();
      releaseRoom();
    };
  }, [matchId, queryClient]);
}

export function useRealtimeMe(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    const releaseRoom = realtimeSocket.retain({ kind: 'me' });
    const stopListening = realtimeSocket.addListener((frame) => {
      if (!('channel' in frame)) return;
      invalidateForFrame(queryClient, frame);
    });
    const stopReconnecting = realtimeSocket.addReconnectListener(() =>
      invalidateForFrame(queryClient, {
        type: 'changed',
        channel: 'me',
        topics: [...USER_TOPICS],
      })
    );
    return () => {
      stopReconnecting();
      stopListening();
      releaseRoom();
    };
  }, [queryClient]);
}
