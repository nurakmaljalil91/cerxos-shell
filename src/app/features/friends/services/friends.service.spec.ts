import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpParams } from '@angular/common/http';
import { of } from 'rxjs';
import { FriendsService } from './friends.service';
import { FriendsMock } from './friends.mock';
import { environment } from '../../../../environments/environment';

describe('FriendsService', () => {
  let service: FriendsService;
  let http: jasmine.SpyObj<HttpClient>;
  let originalTestMode: boolean;
  const friends = `${environment.apiBaseUrl}/api/friends`;
  const profiles = `${environment.apiBaseUrl}/api/publicprofiles`;

  const params = (call: jasmine.CallInfo<jasmine.Func>): HttpParams =>
    (call.args[call.args.length - 1] as { params: HttpParams }).params;

  beforeEach(() => {
    originalTestMode = environment.testMode;
    environment.testMode = false;
    http = jasmine.createSpyObj('HttpClient', ['get', 'post', 'delete']);
    http.get.and.returnValue(of({ success: true }));
    http.post.and.returnValue(of({ success: true }));
    http.delete.and.returnValue(of({ success: true }));

    TestBed.configureTestingModule({
      providers: [{ provide: HttpClient, useValue: http }, FriendsMock],
    });
    service = TestBed.inject(FriendsService);
  });

  afterEach(() => {
    environment.testMode = originalTestMode;
  });

  it('searches public profiles by username', () => {
    service.search('ali').subscribe();

    expect(http.get.calls.mostRecent().args[0]).toBe(`${profiles}/search`);
    expect(params(http.get.calls.mostRecent()).get('username')).toBe('ali');
  });

  it('gets a public profile and a relationship status', () => {
    service.getProfile('u1').subscribe();
    expect(http.get).toHaveBeenCalledWith(`${profiles}/u1`);

    service.getStatus('u1').subscribe();
    expect(http.get).toHaveBeenCalledWith(`${friends}/status/u1`);
  });

  it('lists each section with a page size', () => {
    service.getFriends().subscribe();
    expect(http.get.calls.mostRecent().args[0]).toBe(friends);
    expect(params(http.get.calls.mostRecent()).get('total')).toBe('100');

    service.getIncomingRequests(1).subscribe();
    expect(http.get.calls.mostRecent().args[0]).toBe(`${friends}/requests/incoming`);
    expect(params(http.get.calls.mostRecent()).get('total')).toBe('1');

    service.getOutgoingRequests().subscribe();
    expect(http.get.calls.mostRecent().args[0]).toBe(`${friends}/requests/outgoing`);

    service.getBlocked().subscribe();
    expect(http.get.calls.mostRecent().args[0]).toBe(`${friends}/blocked`);
  });

  it('sends, accepts, declines and cancels requests', () => {
    service.sendRequest('u1').subscribe();
    expect(http.post).toHaveBeenCalledWith(`${friends}/requests`, { userId: 'u1' });

    service.acceptRequest('r1').subscribe();
    expect(http.post).toHaveBeenCalledWith(`${friends}/requests/r1/accept`, null);

    service.declineRequest('r1').subscribe();
    expect(http.post).toHaveBeenCalledWith(`${friends}/requests/r1/decline`, null);

    service.cancelRequest('r1').subscribe();
    expect(http.delete).toHaveBeenCalledWith(`${friends}/requests/r1`);
  });

  it('removes friends, blocks and unblocks', () => {
    service.removeFriend('u1').subscribe();
    expect(http.delete).toHaveBeenCalledWith(`${friends}/u1`);

    service.block('u1').subscribe();
    expect(http.post).toHaveBeenCalledWith(`${friends}/blocked`, { userId: 'u1' });

    service.unblock('u1').subscribe();
    expect(http.delete).toHaveBeenCalledWith(`${friends}/blocked/u1`);
  });

  it("lists a friend's shared wishlists from PlannerService", () => {
    service.getSharedWishlists('u1').subscribe();

    expect(http.get.calls.mostRecent().args[0]).toBe(`${environment.plannerServiceBaseUrl}/api/lists/shared`);
    expect(params(http.get.calls.mostRecent()).get('ownerId')).toBe('u1');
  });

  it('uses the in-memory mock in test mode', () => {
    environment.testMode = true;
    let names: string[] = [];

    service.search('al').subscribe((response) => (names = (response.data?.items ?? []).map((p) => p.username)));

    expect(names).toEqual(['alice']);
    expect(http.get).not.toHaveBeenCalled();
  });
});

describe('FriendsMock', () => {
  it('turns a crossing request into a friendship and blocking removes it', () => {
    const mock = new FriendsMock();
    let status = '';

    // Ben sent a request in the seed data, so sending one back accepts it.
    mock.sendRequest('u-ben').subscribe((response) => (status = response.data?.status ?? ''));
    expect(status).toBe('accepted');

    mock.block('u-ben').subscribe();
    let friends: string[] = [];
    mock.getFriends().subscribe((response) => (friends = (response.data?.items ?? []).map((f) => f.user.userId)));
    expect(friends).not.toContain('u-ben');

    let shared = -1;
    mock.getSharedWishlists('u-ben').subscribe((response) => (shared = response.data?.length ?? -1));
    expect(shared).toBe(0);
  });
});
