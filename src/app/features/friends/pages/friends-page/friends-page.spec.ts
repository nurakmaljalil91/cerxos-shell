import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { errorMessage, FriendsPage } from './friends-page';
import { FriendsService } from '../../services/friends.service';
import { FriendRequestsCountService } from '../../services/friend-requests-count.service';
import { ApiResponse, BlockedUser, Friendship, Page, PublicProfile } from '../../models/friends.models';

const alice: PublicProfile = { userId: 'u-alice', username: 'alice', displayName: 'Alice Tan' };
const ben: PublicProfile = { userId: 'u-ben', username: 'ben', displayName: 'Ben Lee' };
const chen: PublicProfile = { userId: 'u-chen', username: 'chen', displayName: null };

function friendship(id: string, user: PublicProfile, status: Friendship['status'], isOutgoing = false): Friendship {
  return { id, user, status, isOutgoing, requestedAt: '2026-12-01T00:00:00Z' };
}

function page<T>(items: T[]): Observable<ApiResponse<Page<T>>> {
  return of({ success: true, data: { items, totalCount: items.length } as Page<T> });
}

describe('FriendsPage', () => {
  let fixture: ComponentFixture<FriendsPage>;
  let component: FriendsPage;
  let service: jasmine.SpyObj<FriendsService>;
  let count: FriendRequestsCountService;

  async function setup(sections: {
    friends?: Friendship[];
    incoming?: Friendship[];
    outgoing?: Friendship[];
    blocked?: BlockedUser[];
  }): Promise<void> {
    service.getFriends.and.returnValue(page(sections.friends ?? []));
    service.getIncomingRequests.and.returnValue(page(sections.incoming ?? []));
    service.getOutgoingRequests.and.returnValue(page(sections.outgoing ?? []));
    service.getBlocked.and.returnValue(page(sections.blocked ?? []));

    fixture = TestBed.createComponent(FriendsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await render();
  }

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  const el = (): HTMLElement => fixture.nativeElement;
  const section = (name: string): HTMLElement => el().querySelector(`[data-testid="section-${name}"]`) as HTMLElement;
  const buttonNamed = (root: HTMLElement, name: string): HTMLButtonElement | undefined =>
    Array.from(root.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === name);
  const status = (): string => el().querySelector('[data-testid="friends-status"]')!.textContent!.trim();

  beforeEach(async () => {
    service = jasmine.createSpyObj('FriendsService', [
      'getFriends',
      'getIncomingRequests',
      'getOutgoingRequests',
      'getBlocked',
      'search',
      'sendRequest',
      'acceptRequest',
      'declineRequest',
      'cancelRequest',
      'removeFriend',
      'block',
      'unblock',
    ]);

    await TestBed.configureTestingModule({
      imports: [FriendsPage],
      providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: FriendsService, useValue: service }],
    }).compileComponents();
    count = TestBed.inject(FriendRequestsCountService);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
  });

  it('shows every section with an empty state that invites searching when there are no friends', async () => {
    await setup({});

    for (const name of ['incoming', 'friends', 'outgoing', 'blocked']) {
      expect(section(name)).withContext(name).toBeTruthy();
    }
    expect(el().querySelector('[data-testid="friends-empty"]')!.textContent).toContain('Search for people');
  });

  it('lists entries with name and username, and sets the request count', async () => {
    await setup({
      friends: [friendship('f1', alice, 'accepted')],
      incoming: [friendship('r1', ben, 'pending'), friendship('r2', chen, 'pending')],
    });

    expect(section('friends').textContent).toContain('Alice Tan');
    expect(section('friends').textContent).toContain('@alice');
    // A user without a display name is shown by username.
    expect(section('incoming').textContent).toContain('chen');
    expect(count.incoming()).toBe(2);
  });

  it('asks for at least 2 characters and does not search with 1', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-20T00:00:00Z'));
    await setup({});

    component.onSearch('a');
    jasmine.clock().tick(400);
    await render();

    expect(service.search).not.toHaveBeenCalled();
    expect(el().querySelector('[data-testid="search-hint"]')!.textContent).toContain('at least 2 characters');
  });

  it('sends a request from search, after which the result offers "Cancel request"', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-20T00:00:00Z'));
    await setup({});
    service.search.and.returnValue(page([{ ...alice, relationship: 'none' }]));
    service.sendRequest.and.returnValue(of({ success: true, data: friendship('r9', alice, 'pending', true) }));

    component.onSearch('ali');
    jasmine.clock().tick(400);
    await render();
    expect(service.search).toHaveBeenCalledOnceWith('ali');

    const results = el().querySelector('[data-testid="search-results"]') as HTMLElement;
    buttonNamed(results, 'Add Alice Tan as a friend')!.click();
    await render();

    expect(service.sendRequest).toHaveBeenCalledWith('u-alice');
    expect(buttonNamed(results, 'Cancel request to Alice Tan')).toBeTruthy();
    expect(section('outgoing').textContent).toContain('Alice Tan');
    expect(status()).toBe('Friend request sent to Alice Tan.');
  });

  it('shows the action that fits each relationship in search results', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-12-20T00:00:00Z'));
    await setup({ incoming: [friendship('r1', ben, 'pending')] });
    service.search.and.returnValue(
      page([
        { ...alice, relationship: 'friends' },
        { ...ben, relationship: 'request_received' },
        { ...chen, relationship: 'request_sent' },
      ]),
    );

    component.onSearch('xx');
    jasmine.clock().tick(400);
    await render();

    const results = el().querySelector('[data-testid="search-results"]') as HTMLElement;
    const rows = Array.from(results.querySelectorAll('[data-testid="search-result"]'));
    expect(rows[0].textContent).toContain('Friends');
    expect(buttonNamed(results, 'Accept friend request from Ben Lee')).toBeTruthy();
    expect(buttonNamed(results, 'Cancel request to chen')).toBeTruthy();
  });

  it('accepts a request by keyboard: it moves to friends and the result is announced', async () => {
    await setup({ incoming: [friendship('r1', ben, 'pending')] });
    service.acceptRequest.and.returnValue(of({ success: true, data: friendship('r1', ben, 'accepted') }));

    const accept = buttonNamed(section('incoming'), 'Accept friend request from Ben Lee')!;
    // A native, focusable button: keyboard activation (Enter/Space) fires its click.
    expect(accept.tagName).toBe('BUTTON');
    accept.focus();
    expect(document.activeElement).toBe(accept);
    accept.click();
    await render();

    expect(service.acceptRequest).toHaveBeenCalledWith('r1');
    expect(section('incoming').textContent).not.toContain('Ben Lee');
    expect(section('friends').textContent).toContain('Ben Lee');
    expect(status()).toBe('You and Ben Lee are now friends.');
    expect(count.incoming()).toBe(0);
  });

  it('declines a request and cancels a sent one', async () => {
    await setup({ incoming: [friendship('r1', ben, 'pending')], outgoing: [friendship('r2', chen, 'pending', true)] });
    service.declineRequest.and.returnValue(of({ success: true }));
    service.cancelRequest.and.returnValue(of({ success: true }));

    buttonNamed(section('incoming'), 'Decline friend request from Ben Lee')!.click();
    buttonNamed(section('outgoing'), 'Cancel request to chen')!.click();
    await render();

    expect(service.declineRequest).toHaveBeenCalledWith('r1');
    expect(service.cancelRequest).toHaveBeenCalledWith('r2');
    expect(el().querySelectorAll('[data-testid="incoming-request"]').length).toBe(0);
    expect(el().querySelectorAll('[data-testid="outgoing-request"]').length).toBe(0);
  });

  it('keeps the friend when removing is cancelled', async () => {
    await setup({ friends: [friendship('f1', ben, 'accepted')] });

    buttonNamed(section('friends'), 'Remove Ben Lee from friends')!.click();
    await render();
    expect(component.confirmTitle()).toBe('Remove Ben Lee from friends?');

    component.cancelConfirmation();
    await render();

    expect(service.removeFriend).not.toHaveBeenCalled();
    expect(section('friends').textContent).toContain('Ben Lee');
  });

  it('removes a friend after confirmation', async () => {
    await setup({ friends: [friendship('f1', ben, 'accepted')] });
    service.removeFriend.and.returnValue(of({ success: true }));

    component.askRemove(ben);
    component.confirm();
    await render();

    expect(service.removeFriend).toHaveBeenCalledWith('u-ben');
    expect(section('friends').textContent).not.toContain('Ben Lee');
  });

  it('blocks a user after confirmation: removed from friends and requests, shown in blocked users', async () => {
    await setup({ friends: [friendship('f1', ben, 'accepted')], incoming: [friendship('r1', alice, 'pending')] });
    service.block.and.returnValue(of({ success: true, data: { user: ben, blockedAt: '2026-12-20T00:00:00Z' } }));

    buttonNamed(section('friends'), 'Block Ben Lee')!.click();
    await render();
    expect(component.confirmTitle()).toBe('Block Ben Lee?');
    component.confirm();
    await render();

    expect(service.block).toHaveBeenCalledWith('u-ben');
    expect(section('friends').textContent).not.toContain('Ben Lee');
    expect(section('blocked').textContent).toContain('Ben Lee');
    expect(section('incoming').textContent).toContain('Alice Tan');
    expect(status()).toBe('Ben Lee is blocked.');
  });

  it('unblocks a user', async () => {
    await setup({ blocked: [{ user: ben, blockedAt: '2026-12-20T00:00:00Z' }] });
    service.unblock.and.returnValue(of({ success: true }));

    buttonNamed(section('blocked'), 'Unblock Ben Lee')!.click();
    await render();

    expect(service.unblock).toHaveBeenCalledWith('u-ben');
    expect(el().querySelectorAll('[data-testid="blocked-user"]').length).toBe(0);
  });

  it('shows and announces an error when an action fails, leaving the lists unchanged', async () => {
    await setup({ incoming: [friendship('r1', ben, 'pending')] });
    service.acceptRequest.and.returnValue(throwError(() => ({ error: { message: 'Request not found.' } })));

    component.accept(ben, 'r1');
    await render();

    expect(el().querySelector('[data-testid="friends-error"]')!.textContent).toContain('Request not found.');
    expect(status()).toBe('Request not found.');
    expect(section('incoming').textContent).toContain('Ben Lee');
  });

  it('shows an error when the lists cannot be loaded', async () => {
    service.getFriends.and.returnValue(throwError(() => ({ status: 500 })));
    service.getIncomingRequests.and.returnValue(page([]));
    service.getOutgoingRequests.and.returnValue(page([]));
    service.getBlocked.and.returnValue(page([]));
    fixture = TestBed.createComponent(FriendsPage);
    fixture.detectChanges();
    await render();

    expect(el().querySelector('[data-testid="friends-error"]')!.textContent).toContain('could not be loaded');
  });

  it('reads API error messages with a fallback', () => {
    expect(errorMessage({ error: { message: 'Nope' } }, 'fallback')).toBe('Nope');
    expect(errorMessage(null, 'fallback')).toBe('fallback');
  });
});
