import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import { finalize, Observable, Subscription } from 'rxjs';
import {
  CxsBadgeComponent,
  CxsButtonComponent,
  CxsDataTableCellDirective,
  CxsDataTableColumn,
  CxsDataTableComponent,
  CxsDialogComponent,
} from 'cerxos-ui';
import {
  UserDto,
  UserLoginAttemptDto,
  UserSignInSessionDto,
} from '../../../../shared/models/model';
import { UsersService } from '../../services/users.service';
import { toLocalDateTime } from './local-date-time';

const PAGE_SIZE = 5;
const LOAD_ERROR = 'Sign-in activity could not be loaded.';
const REVOKE_ERROR = 'The session could not be revoked. Try again.';

type Section<T> = {
  items: T[];
  total: number;
  page: number;
  loading: boolean;
  error: string | null;
};

type PageResponse<T> = {
  success?: boolean;
  message?: string | undefined;
  data?: { items?: T[] | undefined; totalCount?: number } | undefined;
};

const emptySection = { items: [], total: 0, page: 1, loading: false, error: null };

/** Shows a user's sessions and login history to an admin. It is open while it has a user. */
@Component({
  selector: 'app-user-activity-dialog',
  standalone: true,
  imports: [
    CxsBadgeComponent,
    CxsButtonComponent,
    CxsDataTableCellDirective,
    CxsDataTableComponent,
    CxsDialogComponent,
  ],
  templateUrl: './user-activity-dialog.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserActivityDialog {
  private readonly usersService = inject(UsersService);

  readonly user = input<UserDto | null>(null);
  readonly closed = output<void>();

  readonly pageSize = PAGE_SIZE;
  readonly sessions = signal<Section<UserSignInSessionDto>>(emptySection);
  readonly attempts = signal<Section<UserLoginAttemptDto>>(emptySection);

  readonly revokeTarget = signal<UserSignInSessionDto | null>(null);
  readonly revoking = signal(false);
  readonly revokeError = signal<string | null>(null);

  readonly sessionColumns: CxsDataTableColumn[] = [
    { key: 'device', label: 'Device' },
    { key: 'ipAddress', label: 'IP address' },
    { key: 'signedInAt', label: 'Signed in' },
    { key: 'lastSeenAt', label: 'Last seen' },
    { key: 'status', label: 'Status' },
    { key: 'actions', label: 'Actions', align: 'right' },
  ];
  readonly attemptColumns: CxsDataTableColumn[] = [
    { key: 'device', label: 'Device' },
    { key: 'ipAddress', label: 'IP address' },
    { key: 'attemptedAt', label: 'Time' },
    { key: 'outcome', label: 'Outcome' },
  ];

  readonly sessionRows = computed(() =>
    this.sessions().items.map((session) => ({
      session,
      device: session.deviceName,
      ipAddress: session.ipAddress ?? 'Unknown',
      signedInAt: toLocalDateTime(session.signedInAt, 'Unknown'),
      lastSeenAt: toLocalDateTime(session.lastSeenAt, 'Unknown'),
      status: session.status,
    })),
  );
  readonly attemptRows = computed(() =>
    this.attempts().items.map((attempt) => ({
      attempt,
      device: attempt.deviceName,
      ipAddress: attempt.ipAddress ?? 'Unknown',
      attemptedAt: toLocalDateTime(attempt.attemptedAt, 'Unknown'),
    })),
  );

  private sessionsRequest?: Subscription;
  private attemptsRequest?: Subscription;
  private revokeRequest?: Subscription;

  constructor() {
    effect(() => {
      const userId = this.user()?.id;
      untracked(() => {
        this.reset();
        if (userId) {
          this.loadSessions(1);
          this.loadAttempts(1);
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.cancelRequests());
  }

  loadSessions(page: number): void {
    this.sessionsRequest?.unsubscribe();
    this.sessionsRequest = this.load(this.sessions, page, (userId) =>
      this.usersService.getUserSessions(userId, page, PAGE_SIZE),
    );
  }

  loadAttempts(page: number): void {
    this.attemptsRequest?.unsubscribe();
    this.attemptsRequest = this.load(this.attempts, page, (userId) =>
      this.usersService.getUserLoginAttempts(userId, page, PAGE_SIZE),
    );
  }

  onAskRevoke(session: UserSignInSessionDto): void {
    this.revokeError.set(null);
    this.revokeTarget.set(session);
  }

  onCancelRevoke(): void {
    if (!this.revoking()) {
      this.revokeTarget.set(null);
    }
  }

  onConfirmRevoke(): void {
    const userId = this.user()?.id;
    const sessionId = this.revokeTarget()?.id;
    if (!userId || !sessionId || this.revoking()) {
      return;
    }

    this.revoking.set(true);
    this.revokeError.set(null);
    this.revokeRequest = this.usersService
      .revokeUserSession(userId, sessionId)
      .pipe(finalize(() => this.revoking.set(false)))
      .subscribe({
        next: (response) => {
          const revoked = response?.data;
          if (!response?.success || !revoked) {
            this.revokeError.set(response?.message ?? REVOKE_ERROR);
            return;
          }

          this.sessions.update((section) => ({
            ...section,
            items: section.items.map((item) => (item.id === sessionId ? revoked : item)),
          }));
          this.revokeTarget.set(null);
        },
        error: (err) => this.revokeError.set(err?.error?.message ?? REVOKE_ERROR),
      });
  }

  private load<T>(
    section: WritableSignal<Section<T>>,
    page: number,
    request: (userId: string) => Observable<PageResponse<T>>,
  ): Subscription | undefined {
    const userId = this.user()?.id;
    if (!userId) {
      return undefined;
    }

    section.update((current) => ({ ...current, page, loading: true, error: null }));
    const fail = (message?: string): void =>
      section.update((current) => ({ ...current, loading: false, error: message ?? LOAD_ERROR }));

    return request(userId).subscribe({
      next: (response) => {
        const items = response?.data?.items;
        if (!response?.success || !items) {
          fail(response?.message);
          return;
        }

        const total = response.data?.totalCount ?? items.length;
        section.set({ items, total, page, loading: false, error: null });
      },
      error: (err) => fail(err?.error?.message),
    });
  }

  private reset(): void {
    this.cancelRequests();
    this.sessions.set(emptySection);
    this.attempts.set(emptySection);
    this.revokeTarget.set(null);
    this.revokeError.set(null);
  }

  private cancelRequests(): void {
    this.sessionsRequest?.unsubscribe();
    this.attemptsRequest?.unsubscribe();
    this.revokeRequest?.unsubscribe();
  }
}
