import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  ApiResponse,
  BlockedUser,
  FRIENDS_PAGE_SIZE,
  Friendship,
  FriendshipStatus,
  Page,
  PublicProfile,
  SharedWishlist,
} from '../models/friends.models';
import { FriendsMock } from './friends.mock';

/** Calls UserService's friends and public profile routes, and PlannerService for a friend's shared wishlists. */
@Injectable({
  providedIn: 'root',
})
export class FriendsService {
  private readonly http = inject(HttpClient);
  private readonly mock = inject(FriendsMock);
  private readonly friends = `${environment.apiBaseUrl}/api/friends`;
  private readonly profiles = `${environment.apiBaseUrl}/api/publicprofiles`;
  private readonly lists = `${environment.plannerServiceBaseUrl}/api/lists`;

  /** Searches users by username prefix (at least 2 characters). */
  search(username: string): Observable<ApiResponse<Page<PublicProfile>>> {
    if (environment.testMode) {
      return this.mock.search(username);
    }

    const params = new HttpParams().set('username', username).set('total', 20);
    return this.http.get<ApiResponse<Page<PublicProfile>>>(`${this.profiles}/search`, { params });
  }

  /** Gets a user's public profile with their relationship to the signed-in user. */
  getProfile(userId: string): Observable<ApiResponse<PublicProfile>> {
    if (environment.testMode) {
      return this.mock.getProfile(userId);
    }

    return this.http.get<ApiResponse<PublicProfile>>(`${this.profiles}/${userId}`);
  }

  /** Gets the relationship between the signed-in user and another user. */
  getStatus(userId: string): Observable<ApiResponse<FriendshipStatus>> {
    if (environment.testMode) {
      return this.mock.getStatus(userId);
    }

    return this.http.get<ApiResponse<FriendshipStatus>>(`${this.friends}/status/${userId}`);
  }

  /** Lists the signed-in user's friends. */
  getFriends(total = FRIENDS_PAGE_SIZE): Observable<ApiResponse<Page<Friendship>>> {
    if (environment.testMode) {
      return this.mock.getFriends();
    }

    return this.http.get<ApiResponse<Page<Friendship>>>(this.friends, { params: this.page(total) });
  }

  /** Lists friend requests others sent to the signed-in user. */
  getIncomingRequests(total = FRIENDS_PAGE_SIZE): Observable<ApiResponse<Page<Friendship>>> {
    if (environment.testMode) {
      return this.mock.getIncomingRequests();
    }

    return this.http.get<ApiResponse<Page<Friendship>>>(`${this.friends}/requests/incoming`, {
      params: this.page(total),
    });
  }

  /** Lists friend requests the signed-in user sent. */
  getOutgoingRequests(total = FRIENDS_PAGE_SIZE): Observable<ApiResponse<Page<Friendship>>> {
    if (environment.testMode) {
      return this.mock.getOutgoingRequests();
    }

    return this.http.get<ApiResponse<Page<Friendship>>>(`${this.friends}/requests/outgoing`, {
      params: this.page(total),
    });
  }

  /** Lists users the signed-in user blocked. */
  getBlocked(total = FRIENDS_PAGE_SIZE): Observable<ApiResponse<Page<BlockedUser>>> {
    if (environment.testMode) {
      return this.mock.getBlocked();
    }

    return this.http.get<ApiResponse<Page<BlockedUser>>>(`${this.friends}/blocked`, {
      params: this.page(total),
    });
  }

  /** Sends a friend request. When the other user already asked, they become friends at once. */
  sendRequest(userId: string): Observable<ApiResponse<Friendship>> {
    if (environment.testMode) {
      return this.mock.sendRequest(userId);
    }

    return this.http.post<ApiResponse<Friendship>>(`${this.friends}/requests`, { userId });
  }

  /** Accepts an incoming request. */
  acceptRequest(requestId: string): Observable<ApiResponse<Friendship>> {
    if (environment.testMode) {
      return this.mock.acceptRequest(requestId);
    }

    return this.http.post<ApiResponse<Friendship>>(`${this.friends}/requests/${requestId}/accept`, null);
  }

  /** Declines an incoming request. */
  declineRequest(requestId: string): Observable<ApiResponse<string>> {
    if (environment.testMode) {
      return this.mock.declineRequest(requestId);
    }

    return this.http.post<ApiResponse<string>>(`${this.friends}/requests/${requestId}/decline`, null);
  }

  /** Cancels a request the signed-in user sent. */
  cancelRequest(requestId: string): Observable<ApiResponse<string>> {
    if (environment.testMode) {
      return this.mock.cancelRequest(requestId);
    }

    return this.http.delete<ApiResponse<string>>(`${this.friends}/requests/${requestId}`);
  }

  /** Ends a friendship. */
  removeFriend(userId: string): Observable<ApiResponse<string>> {
    if (environment.testMode) {
      return this.mock.removeFriend(userId);
    }

    return this.http.delete<ApiResponse<string>>(`${this.friends}/${userId}`);
  }

  /** Blocks a user, ending any friendship or request with them. */
  block(userId: string): Observable<ApiResponse<BlockedUser>> {
    if (environment.testMode) {
      return this.mock.block(userId);
    }

    return this.http.post<ApiResponse<BlockedUser>>(`${this.friends}/blocked`, { userId });
  }

  /** Unblocks a user. */
  unblock(userId: string): Observable<ApiResponse<string>> {
    if (environment.testMode) {
      return this.mock.unblock(userId);
    }

    return this.http.delete<ApiResponse<string>>(`${this.friends}/blocked/${userId}`);
  }

  /** Lists the wishlists a friend shares with friends; empty when they are not a friend. */
  getSharedWishlists(ownerId: string): Observable<ApiResponse<SharedWishlist[]>> {
    if (environment.testMode) {
      return this.mock.getSharedWishlists(ownerId);
    }

    const params = new HttpParams().set('ownerId', ownerId);
    return this.http.get<ApiResponse<SharedWishlist[]>>(`${this.lists}/shared`, { params });
  }

  private page(total: number): HttpParams {
    return new HttpParams().set('page', 1).set('total', total);
  }
}
