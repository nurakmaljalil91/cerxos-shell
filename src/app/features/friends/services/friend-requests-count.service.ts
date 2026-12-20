import { inject, Injectable, signal } from '@angular/core';
import { FriendsService } from './friends.service';

/**
 * Holds the number of incoming friend requests for the navigation badge. The Friends page updates it after each
 * change, so the badge stays right without reloading.
 */
@Injectable({
  providedIn: 'root',
})
export class FriendRequestsCountService {
  private readonly friends = inject(FriendsService);
  private readonly count = signal(0);

  /** The number of incoming pending friend requests. */
  readonly incoming = this.count.asReadonly();

  /** Loads the count from UserService. A failure keeps the last known count. */
  refresh(): void {
    this.friends.getIncomingRequests(1).subscribe({
      next: (response) => this.count.set(response.data?.totalCount ?? 0),
      error: () => undefined,
    });
  }

  /** Sets the count from a list already loaded. */
  set(count: number): void {
    this.count.set(Math.max(0, count));
  }
}
