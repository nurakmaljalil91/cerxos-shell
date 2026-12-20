import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { formatTotals, ProfileViewPage } from './profile-view-page';
import { FriendsService } from '../../services/friends.service';
import { FriendRequestsCountService } from '../../services/friend-requests-count.service';
import { PublicProfile, SharedWishlist } from '../../models/friends.models';

const ben: PublicProfile = {
  userId: 'u-ben',
  username: 'ben',
  displayName: 'Ben Lee',
  bio: 'Likes trains.',
  relationship: 'friends',
};

const wishlist: SharedWishlist = {
  id: 42,
  name: 'Birthday',
  kind: 'wishlist',
  ownerId: 'u-ben',
  visibility: 'friends',
  openCount: 3,
  totalCount: 4,
  unboughtTotals: [{ currency: 'MYR', amount: 420 }],
};

describe('ProfileViewPage', () => {
  let fixture: ComponentFixture<ProfileViewPage>;
  let service: jasmine.SpyObj<FriendsService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let refreshCount: jasmine.Spy;

  const el = (): HTMLElement => fixture.nativeElement;
  const testId = (id: string): HTMLElement | null => el().querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const button = (text: string): HTMLButtonElement | undefined =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === text);

  async function open(profile: PublicProfile | 'missing', wishlists: SharedWishlist[] = []): Promise<void> {
    service.getProfile.and.returnValue(
      profile === 'missing' ? throwError(() => ({ status: 404 })) : of({ success: true, data: profile }),
    );
    service.getSharedWishlists.and.returnValue(of({ success: true, data: wishlists }));
    fixture = TestBed.createComponent(ProfileViewPage);
    fixture.detectChanges();
    await render();
  }

  async function render(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    service = jasmine.createSpyObj('FriendsService', [
      'getProfile',
      'getSharedWishlists',
      'getIncomingRequests',
      'getOutgoingRequests',
      'sendRequest',
      'acceptRequest',
      'declineRequest',
      'cancelRequest',
      'block',
      'unblock',
    ]);
    params = new BehaviorSubject(convertToParamMap({ userId: 'u-ben' }));
    refreshCount = jasmine.createSpy('refresh');

    await TestBed.configureTestingModule({
      imports: [ProfileViewPage],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: FriendsService, useValue: service },
        { provide: FriendRequestsCountService, useValue: { refresh: refreshCount } },
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable() } },
      ],
    }).compileComponents();
  });

  it("lists a friend's shared wishlists, each linking to the read-only view", async () => {
    await open(ben, [wishlist]);

    expect(service.getProfile).toHaveBeenCalledWith('u-ben');
    expect(el().querySelector('h1')!.textContent).toContain('Ben Lee');
    expect(el().textContent).toContain('@ben');
    expect(testId('profile-bio')!.textContent).toContain('Likes trains.');
    const link = testId('shared-wishlist') as HTMLAnchorElement;
    expect(link.textContent).toContain('Birthday');
    expect(link.textContent).toContain('3 to buy');
    expect(link.textContent).toContain('MYR 420.00');
    expect(link.getAttribute('href')).toBe('/planning/lists/shared/42');
  });

  it('says so when a friend shares no wishlists', async () => {
    await open(ben, []);

    expect(testId('no-shared-wishlists')!.textContent).toContain('Ben Lee is not sharing any wishlists yet.');
  });

  it('lists no wishlists for a non-friend and offers "Add friend"', async () => {
    await open({ ...ben, relationship: 'none' });

    expect(testId('shared-wishlists')).toBeNull();
    expect(service.getSharedWishlists).not.toHaveBeenCalled();
    expect(button('Add friend')).toBeTruthy();
  });

  it('sends a request from the profile and then offers to cancel it', async () => {
    await open({ ...ben, relationship: 'none' });
    service.sendRequest.and.returnValue(
      of({
        success: true,
        data: { id: 'r1', user: ben, status: 'pending', isOutgoing: true, requestedAt: '2026-12-20T00:00:00Z' },
      }),
    );
    service.cancelRequest.and.returnValue(of({ success: true }));

    button('Add friend')!.click();
    await render();
    expect(service.sendRequest).toHaveBeenCalledWith('u-ben');
    expect(testId('profile-status')!.textContent).toContain('Friend request sent to Ben Lee.');

    button('Cancel request')!.click();
    await render();
    expect(service.cancelRequest).toHaveBeenCalledWith('r1');
    expect(button('Add friend')).toBeTruthy();
  });

  it('accepts a request from the profile and then shows shared wishlists', async () => {
    await open({ ...ben, relationship: 'request_received' }, [wishlist]);
    service.getIncomingRequests.and.returnValue(
      of({
        success: true,
        data: { items: [{ id: 'r7', user: ben, status: 'pending', isOutgoing: false, requestedAt: '' }] },
      }),
    );
    service.acceptRequest.and.returnValue(of({ success: true }));

    button('Accept')!.click();
    await render();

    expect(service.acceptRequest).toHaveBeenCalledWith('r7');
    expect(refreshCount).toHaveBeenCalled();
    expect(testId('shared-wishlist')).toBeTruthy();
  });

  it('blocks after confirmation and hides the wishlists', async () => {
    await open(ben, [wishlist]);
    service.block.and.returnValue(of({ success: true }));

    button('Block')!.click();
    await render();
    expect(service.block).not.toHaveBeenCalled();

    testId('confirm-block')!.click();
    await render();

    expect(service.block).toHaveBeenCalledWith('u-ben');
    expect(testId('shared-wishlists')).toBeNull();
    expect(button('Unblock')).toBeTruthy();
  });

  it('shows "not available" for a hidden or deleted user', async () => {
    await open('missing');

    expect(testId('profile-not-found')).toBeTruthy();
    expect(testId('back-to-friends')!.getAttribute('href')).toBe('/friends');
  });

  it('shows no relationship actions on your own profile', async () => {
    await open({ ...ben, relationship: null });

    expect(button('Add friend')).toBeUndefined();
    expect(button('Block')).toBeUndefined();
  });

  it('formats unbought totals', () => {
    expect(formatTotals([{ currency: 'MYR', amount: 420 }, { currency: 'USD', amount: 15.5 }])).toBe(
      'MYR 420.00 · USD 15.50',
    );
    expect(formatTotals(null)).toBe('');
  });
});
