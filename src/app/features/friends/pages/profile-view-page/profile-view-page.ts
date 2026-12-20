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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, Observable } from 'rxjs';
import {
  CxsAlertComponent,
  CxsAvatarComponent,
  CxsBadgeComponent,
  CxsButtonComponent,
  CxsCardComponent,
  CxsDialogComponent,
} from 'cerxos-ui';
import {
  ApiResponse,
  displayNameOf,
  FriendRelationship,
  MoneyTotal,
  PublicProfile,
  SharedWishlist,
} from '../../models/friends.models';
import { FriendsService } from '../../services/friends.service';
import { FriendRequestsCountService } from '../../services/friend-requests-count.service';
import { errorMessage } from '../friends-page/friends-page';

/** Formats unbought totals such as "MYR 420.00 · USD 15.00". */
export function formatTotals(totals: MoneyTotal[] | null | undefined): string {
  return (totals ?? [])
    .map((total) => `${total.currency} ${Number(total.amount).toFixed(2)}`)
    .join(' · ');
}

/**
 * A user's public profile: avatar, name, username, bio and the action that fits the relationship. For a friend it
 * lists the wishlists they share, each opening the read-only wishlist view in the planning app.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-profile-view-page',
  imports: [
    RouterLink,
    CxsAlertComponent,
    CxsAvatarComponent,
    CxsBadgeComponent,
    CxsButtonComponent,
    CxsCardComponent,
    CxsDialogComponent,
  ],
  templateUrl: './profile-view-page.html',
})
export class ProfileViewPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(FriendsService);
  private readonly requestCount = inject(FriendRequestsCountService);
  private readonly destroyRef = inject(DestroyRef);

  readonly profile = signal<PublicProfile | null>(null);
  readonly wishlists = signal<SharedWishlist[]>([]);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly error = signal<string | null>(null);
  readonly wishlistsError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly status = signal('');
  readonly confirmBlock = signal(false);

  readonly name = computed(() => {
    const profile = this.profile();
    return profile ? displayNameOf(profile) : '';
  });
  readonly relationship = computed(() => this.profile()?.relationship ?? null);
  readonly isSelf = computed(() => !!this.profile() && (this.profile()!.relationship ?? null) === null);

  readonly formatTotals = formatTotals;

  /** The id of the pending request between the two users, when there is one. */
  private requestId: string | null = null;

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const userId = params.get('userId');
      if (userId) {
        this.load(userId);
      }
    });
  }

  /** Loads the profile, and the shared wishlists when the user is a friend. */
  load(userId: string): void {
    this.loading.set(true);
    this.notFound.set(false);
    this.error.set(null);
    this.wishlists.set([]);
    this.service
      .getProfile(userId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.profile.set(response.data ?? null);
          this.notFound.set(!response.data);
          this.loading.set(false);
          this.afterRelationshipChange();
        },
        error: (error) => {
          this.loading.set(false);
          if ((error as { status?: number })?.status === 404) {
            this.notFound.set(true);
          } else {
            this.error.set(errorMessage(error, 'This profile could not be loaded. Please try again.'));
          }
        },
      });
  }

  /** Sends a friend request, or accepts at once when they already asked. */
  addFriend(): void {
    const profile = this.profile();
    if (!profile) {
      return;
    }
    this.act(this.service.sendRequest(profile.userId), (response) => {
      const accepted = response.data?.status === 'accepted';
      this.requestId = accepted ? null : (response.data?.id ?? null);
      this.setRelationship(accepted ? 'friends' : 'request_sent');
      if (accepted) {
        this.requestCount.refresh();
      }
      return accepted ? `You and ${this.name()} are now friends.` : `Friend request sent to ${this.name()}.`;
    });
  }

  /** Cancels the request sent to this user. */
  cancelRequest(): void {
    this.withRequest('outgoing', (id) =>
      this.act(this.service.cancelRequest(id), () => {
        this.setRelationship('none');
        return `Friend request to ${this.name()} cancelled.`;
      }),
    );
  }

  /** Accepts this user's request. */
  accept(): void {
    this.withRequest('incoming', (id) =>
      this.act(this.service.acceptRequest(id), () => {
        this.setRelationship('friends');
        this.requestCount.refresh();
        return `You and ${this.name()} are now friends.`;
      }),
    );
  }

  /** Declines this user's request. */
  decline(): void {
    this.withRequest('incoming', (id) =>
      this.act(this.service.declineRequest(id), () => {
        this.setRelationship('none');
        this.requestCount.refresh();
        return `Friend request from ${this.name()} declined.`;
      }),
    );
  }

  /** Blocks this user after confirmation. */
  block(): void {
    const profile = this.profile();
    this.confirmBlock.set(false);
    if (!profile) {
      return;
    }
    this.act(this.service.block(profile.userId), () => {
      this.setRelationship('blocked');
      this.requestCount.refresh();
      return `${this.name()} is blocked.`;
    });
  }

  /** Unblocks this user. */
  unblock(): void {
    const profile = this.profile();
    if (!profile) {
      return;
    }
    this.act(this.service.unblock(profile.userId), () => {
      this.setRelationship('none');
      return `${this.name()} is unblocked.`;
    });
  }

  private withRequest(direction: 'incoming' | 'outgoing', run: (id: string) => void): void {
    if (this.requestId) {
      run(this.requestId);
      return;
    }
    const userId = this.profile()?.userId;
    const list =
      direction === 'incoming' ? this.service.getIncomingRequests() : this.service.getOutgoingRequests();
    list
      .pipe(
        map((response) => response.data?.items?.find((f) => f.user.userId === userId)?.id ?? null),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (id) => {
          if (id) {
            this.requestId = id;
            run(id);
          } else {
            this.load(userId!);
          }
        },
        error: (error) => this.error.set(errorMessage(error, 'That did not work. Please try again.')),
      });
  }

  private act<T>(call: Observable<ApiResponse<T>>, onSuccess: (response: ApiResponse<T>) => string): void {
    this.busy.set(true);
    this.error.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.busy.set(false);
        this.status.set(onSuccess(response));
      },
      error: (error) => {
        this.busy.set(false);
        const message = errorMessage(error, 'That did not work. Please try again.');
        this.error.set(message);
        this.status.set(message);
      },
    });
  }

  private setRelationship(relationship: FriendRelationship): void {
    this.profile.update((profile) => (profile ? { ...profile, relationship } : profile));
    if (relationship !== 'request_sent' && relationship !== 'request_received') {
      this.requestId = null;
    }
    this.afterRelationshipChange();
  }

  private afterRelationshipChange(): void {
    const profile = this.profile();
    this.wishlistsError.set(null);
    if (!profile || profile.relationship !== 'friends') {
      this.wishlists.set([]);
      return;
    }
    this.service
      .getSharedWishlists(profile.userId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.wishlists.set(response.data ?? []),
        error: () => this.wishlistsError.set('Shared wishlists could not be loaded right now.'),
      });
  }
}
