import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import {
  ApiResponse,
  BlockedUser,
  FriendRelationship,
  Friendship,
  FriendshipStatus,
  Page,
  PublicProfile,
  SharedWishlist,
} from '../models/friends.models';

type MockUser = Omit<PublicProfile, 'relationship'>;

const USERS: MockUser[] = [
  { userId: 'u-alice', username: 'alice', displayName: 'Alice Tan', bio: 'Coffee and climbing.' },
  { userId: 'u-ben', username: 'ben', displayName: 'Ben Lee', bio: null },
  { userId: 'u-chen', username: 'chen', displayName: 'Chen Wei', bio: 'Always planning the next trip.' },
  { userId: 'u-dina', username: 'dina', displayName: null, bio: null },
];

const now = (): string => new Date().toISOString();

function page<T>(items: T[]): Page<T> {
  return { items, pageNumber: 1, totalPages: 1, totalCount: items.length };
}

function ok<T>(data: T): Observable<ApiResponse<T>> {
  return of({ success: true, data });
}

/** In-memory friends data for running the shell without backends (`environment.testMode`). */
@Injectable({
  providedIn: 'root',
})
export class FriendsMock {
  private friendships: Friendship[] = [
    this.friendship('f-1', 'u-alice', 'accepted', false),
    this.friendship('f-2', 'u-ben', 'pending', false),
  ];
  private blocked: BlockedUser[] = [];
  private nextId = 3;

  search(username: string): Observable<ApiResponse<Page<PublicProfile>>> {
    const prefix = username.trim().toLowerCase();
    return ok(page(USERS.filter((u) => u.username.startsWith(prefix)).map((u) => this.profile(u.userId))));
  }

  getProfile(userId: string): Observable<ApiResponse<PublicProfile>> {
    return ok(this.profile(userId));
  }

  getStatus(userId: string): Observable<ApiResponse<FriendshipStatus>> {
    return ok({ userId, relationship: this.relationship(userId) });
  }

  getFriends(): Observable<ApiResponse<Page<Friendship>>> {
    return ok(page(this.withProfiles(this.friendships.filter((f) => f.status === 'accepted'))));
  }

  getIncomingRequests(): Observable<ApiResponse<Page<Friendship>>> {
    return ok(page(this.withProfiles(this.friendships.filter((f) => f.status === 'pending' && !f.isOutgoing))));
  }

  getOutgoingRequests(): Observable<ApiResponse<Page<Friendship>>> {
    return ok(page(this.withProfiles(this.friendships.filter((f) => f.status === 'pending' && f.isOutgoing))));
  }

  getBlocked(): Observable<ApiResponse<Page<BlockedUser>>> {
    return ok(page(this.blocked.map((b) => ({ ...b, user: this.profile(b.user.userId) }))));
  }

  sendRequest(userId: string): Observable<ApiResponse<Friendship>> {
    const crossing = this.friendships.find((f) => f.user.userId === userId && f.status === 'pending' && !f.isOutgoing);
    if (crossing) {
      return this.acceptRequest(crossing.id);
    }

    const created = this.friendship(`f-${this.nextId++}`, userId, 'pending', true);
    this.friendships.push(created);
    return ok(this.withProfile(created));
  }

  acceptRequest(requestId: string): Observable<ApiResponse<Friendship>> {
    this.friendships = this.friendships.map((f) =>
      f.id === requestId ? { ...f, status: 'accepted', acceptedAt: now() } : f,
    );
    const accepted = this.friendships.find((f) => f.id === requestId)!;
    return ok(this.withProfile(accepted));
  }

  declineRequest(requestId: string): Observable<ApiResponse<string>> {
    return this.removeWhere((f) => f.id === requestId);
  }

  cancelRequest(requestId: string): Observable<ApiResponse<string>> {
    return this.removeWhere((f) => f.id === requestId);
  }

  removeFriend(userId: string): Observable<ApiResponse<string>> {
    return this.removeWhere((f) => f.user.userId === userId && f.status === 'accepted');
  }

  block(userId: string): Observable<ApiResponse<BlockedUser>> {
    this.friendships = this.friendships.filter((f) => f.user.userId !== userId);
    const entry: BlockedUser = { user: this.profile(userId), blockedAt: now() };
    this.blocked = [...this.blocked.filter((b) => b.user.userId !== userId), entry];
    return ok({ ...entry, user: this.profile(userId) });
  }

  unblock(userId: string): Observable<ApiResponse<string>> {
    this.blocked = this.blocked.filter((b) => b.user.userId !== userId);
    return ok('Unblocked.');
  }

  getSharedWishlists(ownerId: string): Observable<ApiResponse<SharedWishlist[]>> {
    if (this.relationship(ownerId) !== 'friends') {
      return ok([]);
    }

    return ok([
      {
        id: 101,
        name: 'Birthday ideas',
        kind: 'wishlist',
        ownerId,
        visibility: 'friends',
        openCount: 3,
        totalCount: 4,
        unboughtTotals: [{ currency: 'MYR', amount: 420 }],
      },
    ]);
  }

  private removeWhere(match: (f: Friendship) => boolean): Observable<ApiResponse<string>> {
    this.friendships = this.friendships.filter((f) => !match(f));
    return ok('Done.');
  }

  private relationship(userId: string): FriendRelationship {
    if (this.blocked.some((b) => b.user.userId === userId)) {
      return 'blocked';
    }

    const friendship = this.friendships.find((f) => f.user.userId === userId);
    if (!friendship) {
      return 'none';
    }

    if (friendship.status === 'accepted') {
      return 'friends';
    }

    return friendship.isOutgoing ? 'request_sent' : 'request_received';
  }

  private profile(userId: string): PublicProfile {
    const user = USERS.find((u) => u.userId === userId) ?? { userId, username: userId };
    return { ...user, relationship: this.relationship(userId) };
  }

  private withProfile(friendship: Friendship): Friendship {
    return { ...friendship, user: this.profile(friendship.user.userId) };
  }

  private withProfiles(friendships: Friendship[]): Friendship[] {
    return friendships.map((f) => this.withProfile(f));
  }

  private friendship(id: string, userId: string, status: Friendship['status'], isOutgoing: boolean): Friendship {
    const user = USERS.find((u) => u.userId === userId) ?? { userId, username: userId };
    return {
      id,
      user: { ...user },
      status,
      isOutgoing,
      requestedAt: now(),
      acceptedAt: status === 'accepted' ? now() : null,
    };
  }
}
