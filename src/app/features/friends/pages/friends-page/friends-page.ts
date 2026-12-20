import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  Observable,
  of,
  Subject,
  switchMap,
  tap,
} from 'rxjs';
import {
  CxsAlertComponent,
  CxsBadgeComponent,
  CxsButtonComponent,
  CxsCardComponent,
  CxsDialogComponent,
  CxsInputComponent,
} from 'cerxos-ui';
import { PersonRow } from '../../components/person-row/person-row';
import {
  ApiResponse,
  BlockedUser,
  displayNameOf,
  Friendship,
  PublicProfile,
} from '../../models/friends.models';
import { FriendsService } from '../../services/friends.service';
import { FriendRequestsCountService } from '../../services/friend-requests-count.service';

/** The shortest search text that is sent to the server. */
export const MIN_SEARCH_LENGTH = 2;

/** A pending remove or block, waiting for confirmation. */
export type PendingConfirmation = {
  action: 'remove' | 'block';
  profile: PublicProfile;
}

/** Reads the error message an API call returned, or a fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  const body = (error as { error?: ApiResponse<unknown> } | null)?.error;
  return body?.message || fallback;
}

/**
 * The Friends page: search for people, handle incoming and sent requests, and manage friends and blocked users.
 * Every action updates the lists in place and announces its result in a status region.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-friends-page',
  imports: [
    CxsAlertComponent,
    CxsBadgeComponent,
    CxsButtonComponent,
    CxsCardComponent,
    CxsDialogComponent,
    CxsInputComponent,
    PersonRow,
  ],
  templateUrl: './friends-page.html',
})
export class FriendsPage implements OnInit {
  private readonly service = inject(FriendsService);
  private readonly requestCount = inject(FriendRequestsCountService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchTerms = new Subject<string>();

  readonly friends = signal<Friendship[]>([]);
  readonly incoming = signal<Friendship[]>([]);
  readonly outgoing = signal<Friendship[]>([]);
  readonly blocked = signal<BlockedUser[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly query = signal('');
  readonly results = signal<PublicProfile[]>([]);
  readonly searching = signal(false);
  readonly searchError = signal<string | null>(null);
  readonly showSearchHint = computed(() => {
    const length = this.query().trim().length;
    return length > 0 && length < MIN_SEARCH_LENGTH;
  });
  readonly hasSearched = computed(() => this.query().trim().length >= MIN_SEARCH_LENGTH);

  /** The user an action is running for, so only that row shows as busy. */
  readonly busyUserId = signal<string | null>(null);
  /** The last action's result, read out by assistive technology. */
  readonly status = signal('');

  readonly confirmation = signal<PendingConfirmation | null>(null);
  readonly confirmTitle = computed(() => {
    const pending = this.confirmation();
    if (!pending) {
      return '';
    }
    const name = displayNameOf(pending.profile);
    return pending.action === 'remove' ? `Remove ${name} from friends?` : `Block ${name}?`;
  });
  readonly confirmDescription = computed(() =>
    this.confirmation()?.action === 'block'
      ? 'They will be removed from your friends and requests, and will not be able to find you or send you requests.'
      : 'You will no longer see each other’s shared wishlists. You can send a new request later.',
  );

  readonly displayNameOf = displayNameOf;

  ngOnInit(): void {
    this.load();
    this.searchTerms
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((term) => this.runSearch(term)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  /** Reloads every section. */
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      friends: this.service.getFriends(),
      incoming: this.service.getIncomingRequests(),
      outgoing: this.service.getOutgoingRequests(),
      blocked: this.service.getBlocked(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.friends.set(response.friends.data?.items ?? []);
          this.incoming.set(response.incoming.data?.items ?? []);
          this.outgoing.set(response.outgoing.data?.items ?? []);
          this.blocked.set(response.blocked.data?.items ?? []);
          this.requestCount.set(response.incoming.data?.totalCount ?? this.incoming().length);
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(errorMessage(error, 'Your friends could not be loaded. Please try again.'));
          this.loading.set(false);
        },
      });
  }

  /** Handles typing in the search field. Searches only from 2 characters. */
  onSearch(value: string): void {
    this.query.set(value);
    this.searchError.set(null);
    if (value.trim().length < MIN_SEARCH_LENGTH) {
      this.results.set([]);
    }
    this.searchTerms.next(value.trim());
  }

  /** Sends a friend request to a search result. */
  sendRequest(profile: PublicProfile): void {
    this.run(profile, this.service.sendRequest(profile.userId), (response) => {
      const friendship = response.data;
      if (friendship?.status === 'accepted') {
        this.incoming.update((list) => list.filter((f) => f.user.userId !== profile.userId));
        this.friends.update((list) => [friendship, ...list]);
        this.syncCount();
        this.setRelationship(profile.userId, 'friends');
        return `You and ${displayNameOf(profile)} are now friends.`;
      }
      if (friendship) {
        this.outgoing.update((list) => [friendship, ...list]);
      }
      this.setRelationship(profile.userId, 'request_sent');
      return `Friend request sent to ${displayNameOf(profile)}.`;
    });
  }

  /** Cancels the request sent to a user, from the sent section or a search result. */
  cancelRequest(profile: PublicProfile, requestId?: string): void {
    const id = requestId ?? this.outgoing().find((f) => f.user.userId === profile.userId)?.id;
    if (!id) {
      return;
    }
    this.run(profile, this.service.cancelRequest(id), () => {
      this.outgoing.update((list) => list.filter((f) => f.id !== id));
      this.setRelationship(profile.userId, 'none');
      return `Friend request to ${displayNameOf(profile)} cancelled.`;
    });
  }

  /** Accepts an incoming request, from the requests section or a search result. */
  accept(profile: PublicProfile, requestId?: string): void {
    const request = requestId
      ? this.incoming().find((f) => f.id === requestId)
      : this.incoming().find((f) => f.user.userId === profile.userId);
    if (!request) {
      return;
    }
    this.run(profile, this.service.acceptRequest(request.id), (response) => {
      this.incoming.update((list) => list.filter((f) => f.id !== request.id));
      this.friends.update((list) => [response.data ?? { ...request, status: 'accepted' }, ...list]);
      this.syncCount();
      this.setRelationship(profile.userId, 'friends');
      return `You and ${displayNameOf(profile)} are now friends.`;
    });
  }

  /** Declines an incoming request. */
  decline(request: Friendship): void {
    this.run(request.user, this.service.declineRequest(request.id), () => {
      this.incoming.update((list) => list.filter((f) => f.id !== request.id));
      this.syncCount();
      this.setRelationship(request.user.userId, 'none');
      return `Friend request from ${displayNameOf(request.user)} declined.`;
    });
  }

  /** Asks to confirm removing a friend. */
  askRemove(profile: PublicProfile): void {
    this.confirmation.set({ action: 'remove', profile });
  }

  /** Asks to confirm blocking a user. */
  askBlock(profile: PublicProfile): void {
    this.confirmation.set({ action: 'block', profile });
  }

  /** Closes the confirmation without changing anything. */
  cancelConfirmation(): void {
    this.confirmation.set(null);
  }

  /** Carries out the confirmed remove or block. */
  confirm(): void {
    const pending = this.confirmation();
    if (!pending) {
      return;
    }
    this.confirmation.set(null);
    const { profile } = pending;

    if (pending.action === 'remove') {
      this.run(profile, this.service.removeFriend(profile.userId), () => {
        this.friends.update((list) => list.filter((f) => f.user.userId !== profile.userId));
        this.setRelationship(profile.userId, 'none');
        return `${displayNameOf(profile)} was removed from your friends.`;
      });
      return;
    }

    this.run(profile, this.service.block(profile.userId), (response) => {
      const isOther = (f: Friendship): boolean => f.user.userId !== profile.userId;
      this.friends.update((list) => list.filter(isOther));
      this.incoming.update((list) => list.filter(isOther));
      this.outgoing.update((list) => list.filter(isOther));
      this.blocked.update((list) => [
        response.data ?? { user: profile, blockedAt: new Date().toISOString() },
        ...list.filter((b) => b.user.userId !== profile.userId),
      ]);
      this.syncCount();
      this.setRelationship(profile.userId, 'blocked');
      return `${displayNameOf(profile)} is blocked.`;
    });
  }

  /** Unblocks a user. */
  unblock(profile: PublicProfile): void {
    this.run(profile, this.service.unblock(profile.userId), () => {
      this.blocked.update((list) => list.filter((b) => b.user.userId !== profile.userId));
      this.setRelationship(profile.userId, 'none');
      return `${displayNameOf(profile)} is unblocked.`;
    });
  }

  private runSearch(term: string): Observable<unknown> {
    if (term.length < MIN_SEARCH_LENGTH) {
      this.searching.set(false);
      return of(null);
    }
    this.searching.set(true);
    return this.service.search(term).pipe(
      tap((response) => {
        this.results.set(response.data?.items ?? []);
        this.searching.set(false);
      }),
      catchError((error) => {
        this.results.set([]);
        this.searchError.set(errorMessage(error, 'Search failed. Please try again.'));
        this.searching.set(false);
        return of(null);
      }),
    );
  }

  private run<T>(
    profile: PublicProfile,
    call: Observable<ApiResponse<T>>,
    onSuccess: (response: ApiResponse<T>) => string,
  ): void {
    this.busyUserId.set(profile.userId);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.busyUserId.set(null);
        this.status.set(onSuccess(response));
      },
      error: (error) => {
        this.busyUserId.set(null);
        const message = errorMessage(error, 'That did not work. Please try again.');
        this.error.set(message);
        this.status.set(message);
      },
    });
  }

  private setRelationship(userId: string, relationship: PublicProfile['relationship']): void {
    this.results.update((list) => list.map((p) => (p.userId === userId ? { ...p, relationship } : p)));
  }

  private syncCount(): void {
    this.requestCount.set(this.incoming().length);
  }
}
