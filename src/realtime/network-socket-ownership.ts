/**
 * A network session has exactly one authoritative WebSocket writer.
 *
 * The realtime service is intentionally a single active process because its
 * interest graph is process-local. Keeping ownership in the same process
 * makes the claim synchronous and closes the authenticate race before any
 * asynchronous session activation work starts.
 */
export class NetworkSocketOwnership<TOwner extends object> {
  private readonly owners = new Map<string, TOwner>();

  claim(sessionId: string, owner: TOwner): boolean {
    const current = this.owners.get(sessionId);
    if (current) return current === owner;
    this.owners.set(sessionId, owner);
    return true;
  }

  release(sessionId: string, owner: TOwner): boolean {
    if (this.owners.get(sessionId) !== owner) return false;
    this.owners.delete(sessionId);
    return true;
  }

  owns(sessionId: string, owner: TOwner): boolean {
    return this.owners.get(sessionId) === owner;
  }

  isClaimed(sessionId: string): boolean {
    return this.owners.has(sessionId);
  }
}
