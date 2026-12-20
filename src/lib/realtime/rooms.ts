export class RoomRegistry<Member> {
  private readonly membersByRoom = new Map<string, Set<Member>>();
  private readonly roomsByMember = new Map<Member, Set<string>>();

  join(room: string, member: Member): void {
    this.setFor(this.membersByRoom, room).add(member);
    this.setFor(this.roomsByMember, member).add(room);
  }

  leave(room: string, member: Member): void {
    this.membersByRoom.get(room)?.delete(member);
    if (this.membersByRoom.get(room)?.size === 0) this.membersByRoom.delete(room);
    this.roomsByMember.get(member)?.delete(room);
    if (this.roomsByMember.get(member)?.size === 0) this.roomsByMember.delete(member);
  }

  leaveAll(member: Member): void {
    for (const room of this.roomsByMember.get(member) ?? []) {
      this.leave(room, member);
    }
  }

  members(room: string): Member[] {
    return Array.from(this.membersByRoom.get(room) ?? []);
  }

  private setFor<Key, Value>(map: Map<Key, Set<Value>>, key: Key): Set<Value> {
    const existing = map.get(key);
    if (existing) return existing;
    const created = new Set<Value>();
    map.set(key, created);
    return created;
  }
}
