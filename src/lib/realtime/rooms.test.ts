import { describe, expect, it } from 'vitest';
import { RoomRegistry } from './rooms';

describe('room registry', () => {
  it('lists the members of a room', () => {
    const rooms = new RoomRegistry<string>();
    rooms.join('match:m1', 'a');
    rooms.join('match:m1', 'b');
    rooms.join('match:m2', 'c');
    expect(rooms.members('match:m1')).toEqual(['a', 'b']);
    expect(rooms.members('match:none')).toEqual([]);
  });

  it('removes a member from one room', () => {
    const rooms = new RoomRegistry<string>();
    rooms.join('match:m1', 'a');
    rooms.join('match:m1', 'b');
    rooms.leave('match:m1', 'a');
    expect(rooms.members('match:m1')).toEqual(['b']);
  });

  it('removes a member from every room when it leaves', () => {
    const rooms = new RoomRegistry<string>();
    rooms.join('user:u1', 'a');
    rooms.join('match:m1', 'a');
    rooms.join('match:m1', 'b');
    rooms.leaveAll('a');
    expect(rooms.members('user:u1')).toEqual([]);
    expect(rooms.members('match:m1')).toEqual(['b']);
  });
});
