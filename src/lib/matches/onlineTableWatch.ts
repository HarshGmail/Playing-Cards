import type { Collection } from 'mongodb';
import type { LiveGameDoc } from '@/lib/db/collections';
import { logError } from '@/lib/logger';
import type { TableChangeHandlers, Unsubscribe } from './onlineTableWait';

export type LiveGamesCollection = () => Promise<Collection<LiveGameDoc>>;

const WATCH_LOG_LABEL = 'online-table-watch';
const TABLE_CHANGE_OPERATIONS = ['insert', 'replace', 'update', 'delete'];

const noUnsubscribe: Unsubscribe = async () => {};

function tableChangePipeline(matchId: string) {
  return [
    {
      $match: {
        'documentKey._id': matchId,
        operationType: { $in: TABLE_CHANGE_OPERATIONS },
      },
    },
  ];
}

function reportFailure(error: unknown, handlers: TableChangeHandlers) {
  logError(WATCH_LOG_LABEL, error);
  handlers.onFailure(error);
}

export async function watchTableChanges(
  matchId: string,
  handlers: TableChangeHandlers,
  getGames: LiveGamesCollection
): Promise<Unsubscribe> {
  try {
    const games = await getGames();
    const stream = games.watch(tableChangePipeline(matchId));
    stream.on('change', () => handlers.onChange());
    stream.on('error', (error) => reportFailure(error, handlers));
    return () => stream.close().catch((error) => logError(WATCH_LOG_LABEL, error));
  } catch (error) {
    reportFailure(error, handlers);
    return noUnsubscribe;
  }
}
