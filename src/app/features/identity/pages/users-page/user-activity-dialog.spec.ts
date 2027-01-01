import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import {
  BaseResponseOfPaginatedEnumerableOfUserLoginAttemptDto,
  BaseResponseOfPaginatedEnumerableOfUserSignInSessionDto,
  BaseResponseOfUserSignInSessionDto,
  UserSignInSessionDto,
} from '../../../../shared/models/model';
import { UsersService } from '../../services/users.service';
import { toLocalDateTime } from './local-date-time';
import { UserActivityDialog } from './user-activity-dialog';

type Sessions = BaseResponseOfPaginatedEnumerableOfUserSignInSessionDto;
type Attempts = BaseResponseOfPaginatedEnumerableOfUserLoginAttemptDto;

const SIGNED_IN = '2026-12-30T22:15:00Z';
const LAST_SEEN = '2027-01-01T02:00:00Z';

const session = (id: string, status: string): UserSignInSessionDto => ({
  id,
  status,
  deviceType: 'desktop',
  deviceName: `Device ${id}`,
  ipAddress: '203.0.113.7',
  signedInAt: SIGNED_IN,
  lastSeenAt: LAST_SEEN,
});

const pageOf = <T>(
  items: T[],
  totalCount = items.length,
): { success: boolean; data: { items: T[]; totalCount: number } } => ({
  success: true,
  data: { items, totalCount },
});

describe('UserActivityDialog', () => {
  let fixture: ComponentFixture<UserActivityDialog>;
  let users: jasmine.SpyObj<
    Pick<UsersService, 'getUserSessions' | 'getUserLoginAttempts' | 'revokeUserSession'>
  >;

  const root = (): HTMLElement => fixture.nativeElement;
  const section = (name: string): HTMLElement =>
    root().querySelector<HTMLElement>(`section[aria-label="${name}"]`)!;
  const row = (name: string): HTMLElement =>
    [...root().querySelectorAll<HTMLElement>('tbody tr')].find((item) =>
      item.textContent?.includes(name),
    )!;
  const click = async (label: string, within: HTMLElement = root()): Promise<void> => {
    const button = [...within.querySelectorAll<HTMLButtonElement>('button')].find(
      (item) => item.textContent?.trim() === label,
    );
    if (!button) {
      throw new Error(`No "${label}" button`);
    }
    button.click();
    await fixture.whenStable();
  };
  const hasButton = (label: string, within: HTMLElement): boolean =>
    [...within.querySelectorAll('button')].some((item) => item.textContent?.trim() === label);

  const open = async (
    sessions: Observable<Sessions> = of(pageOf([session('a', 'active'), session('b', 'active')])),
    attempts: Observable<Attempts> = of(pageOf([])),
  ): Promise<void> => {
    users.getUserSessions.and.returnValue(sessions);
    users.getUserLoginAttempts.and.returnValue(attempts);
    fixture.componentRef.setInput('user', { id: 'user-1', username: 'alice' });
    await fixture.whenStable();
  };

  beforeEach(async () => {
    users = jasmine.createSpyObj('UsersService', [
      'getUserSessions',
      'getUserLoginAttempts',
      'revokeUserSession',
    ]);
    await TestBed.configureTestingModule({
      imports: [UserActivityDialog],
      providers: [provideZonelessChangeDetection(), { provide: UsersService, useValue: users }],
    }).compileComponents();
    fixture = TestBed.createComponent(UserActivityDialog);
    await fixture.whenStable();
  });

  it('is closed and loads nothing without a user', () => {
    expect(root().querySelector('[role="dialog"]')).toBeNull();
    expect(users.getUserSessions).not.toHaveBeenCalled();
  });

  it('shows sessions and login history in local time', async () => {
    await open(
      of(pageOf([session('a', 'active'), session('b', 'revoked'), session('c', 'expired')])),
      of(
        pageOf([
          {
            id: '1',
            attemptedAt: SIGNED_IN,
            isSuccessful: true,
            deviceName: 'Cerxos CLI',
            ipAddress: '198.51.100.1',
          },
          {
            id: '2',
            attemptedAt: SIGNED_IN,
            isSuccessful: false,
            failureReason: 'Invalid password.',
            deviceName: 'Phone',
          },
        ]),
      ),
    );

    expect(root().textContent).toContain('alice');
    expect(row('Device a').textContent).toContain('203.0.113.7');
    expect(row('Device a').textContent).toContain(toLocalDateTime(SIGNED_IN, ''));
    expect(row('Device a').textContent).toContain(toLocalDateTime(LAST_SEEN, ''));
    expect(row('Device a').textContent).toContain('Active');
    expect(row('Device b').textContent).toContain('Revoked');
    expect(row('Device c').textContent).toContain('Expired');
    expect(row('Cerxos CLI').textContent).toContain('198.51.100.1');
    expect(row('Cerxos CLI').textContent).toContain('Signed in');
    expect(row('Phone').textContent).toContain('Failed');
    expect(row('Phone').textContent).toContain('Invalid password.');
  });

  it('offers revoke for active sessions only', async () => {
    await open(
      of(pageOf([session('a', 'active'), session('b', 'revoked'), session('c', 'expired')])),
    );

    expect(hasButton('Revoke', row('Device a'))).toBeTrue();
    expect(hasButton('Revoke', row('Device b'))).toBeFalse();
    expect(hasButton('Revoke', row('Device c'))).toBeFalse();
  });

  it('says when there is no activity', async () => {
    await open(of(pageOf([])));

    expect(section('Sessions').textContent).toContain('No sessions recorded.');
    expect(section('Login history').textContent).toContain('No login attempts recorded.');
  });

  it('shows that it is loading', async () => {
    await open(new Subject<Sessions>());

    expect(section('Sessions').textContent).toContain('Loading');
  });

  it('shows an error and tries again', async () => {
    await open(throwError(() => new Error('offline')));
    expect(section('Sessions').querySelector('[role="alert"]')).not.toBeNull();
    expect(section('Login history').querySelector('[role="alert"]')).toBeNull();

    users.getUserSessions.and.returnValue(of(pageOf([session('a', 'active')])));
    await click('Try again');

    expect(section('Sessions').querySelector('[role="alert"]')).toBeNull();
    expect(row('Device a')).toBeDefined();
  });

  it('loads further pages', async () => {
    await open(of(pageOf([session('a', 'active')], 6)));
    users.getUserSessions.and.returnValue(of(pageOf([session('f', 'expired')], 6)));

    await click('Next', section('Sessions'));

    expect(users.getUserSessions).toHaveBeenCalledWith('user-1', 2, 5);
    expect(row('Device f')).toBeDefined();
  });

  it('ignores a late response for the previous user', async () => {
    const late = new Subject<Sessions>();
    await open(late);
    users.getUserSessions.and.returnValue(of(pageOf([session('b', 'active')])));
    fixture.componentRef.setInput('user', { id: 'user-2', username: 'bob' });
    await fixture.whenStable();

    late.next(pageOf([session('a', 'active')]));
    await fixture.whenStable();

    expect(row('Device a')).toBeUndefined();
    expect(row('Device b')).toBeDefined();
  });

  it('revokes a session after confirmation, without reloading', async () => {
    await open();
    users.revokeUserSession.and.returnValue(of({ success: true, data: session('a', 'revoked') }));

    await click('Revoke', row('Device a'));
    expect(root().textContent).toContain('may keep access for a short time');
    expect(users.revokeUserSession).not.toHaveBeenCalled();
    await click('Revoke session');

    expect(users.revokeUserSession).toHaveBeenCalledOnceWith('user-1', 'a');
    expect(row('Device a').textContent).toContain('Revoked');
    expect(row('Device b').textContent).toContain('Active');
    expect(root().textContent).not.toContain('Revoke session?');
    expect(users.getUserSessions).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the confirmation is cancelled', async () => {
    await open();

    await click('Revoke', row('Device a'));
    await click('Cancel');

    expect(users.revokeUserSession).not.toHaveBeenCalled();
    expect(row('Device a').textContent).toContain('Active');
    expect(root().textContent).not.toContain('Revoke session?');
  });

  it('shows a failed revoke and allows another try', async () => {
    await open();
    users.revokeUserSession.and.returnValue(
      throwError(() => new Error('offline')) as Observable<BaseResponseOfUserSignInSessionDto>,
    );

    await click('Revoke', row('Device a'));
    await click('Revoke session');

    expect(root().textContent).toContain('could not be revoked');
    expect(row('Device a').textContent).toContain('Active');
    expect(hasButton('Revoke session', root())).toBeTrue();
  });
});
