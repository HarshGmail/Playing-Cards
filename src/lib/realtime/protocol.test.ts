import { describe, expect, it } from 'vitest';
import {
  ME_CHANNEL,
  parseClientFrame,
  parseServerFrame,
  realtimeUrlFor,
  roomKeyForChange,
  roomKeyForSubscription,
  roomOfFrame,
  serverFrameFor,
  subscriptionFrame,
} from './protocol';

const MATCH_ID = '66a1b2c3d4e5f60718293a4b';

describe('realtime protocol', () => {
  it('accepts a match subscribe and unsubscribe', () => {
    expect(parseClientFrame(JSON.stringify({ type: 'subscribe', matchId: MATCH_ID }))).toEqual({
      type: 'subscribe',
      matchId: MATCH_ID,
    });
    expect(parseClientFrame(JSON.stringify({ type: 'unsubscribe', matchId: MATCH_ID }))).toEqual({
      type: 'unsubscribe',
      matchId: MATCH_ID,
    });
  });

  it('accepts the me channel', () => {
    expect(parseClientFrame(JSON.stringify({ type: 'subscribe', channel: 'me' }))).toEqual({
      type: 'subscribe',
      channel: ME_CHANNEL,
    });
  });

  it('rejects malformed frames', () => {
    expect(parseClientFrame('not json')).toBeNull();
    expect(parseClientFrame(JSON.stringify({ type: 'publish', matchId: MATCH_ID }))).toBeNull();
    expect(parseClientFrame(JSON.stringify({ type: 'subscribe', matchId: 'short' }))).toBeNull();
    expect(parseClientFrame(JSON.stringify({ type: 'subscribe', channel: 'everyone' }))).toBeNull();
  });

  it('derives the room a subscription names', () => {
    expect(roomOfFrame({ type: 'subscribe', matchId: MATCH_ID })).toEqual({
      kind: 'match',
      matchId: MATCH_ID,
    });
    expect(roomOfFrame({ type: 'subscribe', channel: ME_CHANNEL })).toEqual({ kind: 'me' });
  });

  it('builds subscription frames the server accepts', () => {
    const frame = subscriptionFrame('subscribe', { kind: 'match', matchId: MATCH_ID });
    expect(parseClientFrame(JSON.stringify(frame))).toEqual(frame);
    expect(subscriptionFrame('unsubscribe', { kind: 'me' })).toEqual({
      type: 'unsubscribe',
      channel: ME_CHANNEL,
    });
  });

  it('keys a me subscription by the signed-in user and a match by its id', () => {
    expect(roomKeyForSubscription({ kind: 'me' }, 'u1')).toBe('user:u1');
    expect(roomKeyForSubscription({ kind: 'match', matchId: MATCH_ID }, 'u1')).toBe(
      `match:${MATCH_ID}`
    );
    expect(roomKeyForChange({ scope: 'user', userId: 'u1', topics: ['invites'] })).toBe('user:u1');
  });

  it('serialises changes as invalidation-only frames', () => {
    expect(
      serverFrameFor({ scope: 'match', matchId: MATCH_ID, topics: ['rounds', 'match'] })
    ).toEqual({ type: 'changed', matchId: MATCH_ID, topics: ['rounds', 'match'] });
    expect(serverFrameFor({ scope: 'user', userId: 'u1', topics: ['notifications'] })).toEqual({
      type: 'changed',
      channel: ME_CHANNEL,
      topics: ['notifications'],
    });
  });

  it('parses server frames and rejects unknown topics', () => {
    expect(
      parseServerFrame(JSON.stringify({ type: 'changed', matchId: MATCH_ID, topics: ['live'] }))
    ).toEqual({ type: 'changed', matchId: MATCH_ID, topics: ['live'] });
    expect(
      parseServerFrame(JSON.stringify({ type: 'changed', matchId: MATCH_ID, topics: ['secrets'] }))
    ).toBeNull();
  });

  it('chooses ws or wss from the page protocol', () => {
    expect(realtimeUrlFor({ protocol: 'https:', host: 'playing-cards.my-finances.site' })).toBe(
      'wss://playing-cards.my-finances.site/ws'
    );
    expect(realtimeUrlFor({ protocol: 'http:', host: 'localhost:3000' })).toBe(
      'ws://localhost:3000/ws'
    );
  });
});
