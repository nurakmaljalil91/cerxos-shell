import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FriendRequestsCountService } from './friend-requests-count.service';
import { FriendsService } from './friends.service';

describe('FriendRequestsCountService', () => {
  let service: FriendRequestsCountService;
  let friends: jasmine.SpyObj<FriendsService>;

  beforeEach(() => {
    friends = jasmine.createSpyObj('FriendsService', ['getIncomingRequests']);
    TestBed.configureTestingModule({ providers: [{ provide: FriendsService, useValue: friends }] });
    service = TestBed.inject(FriendRequestsCountService);
  });

  it('loads the incoming request count with a single-item page', () => {
    friends.getIncomingRequests.and.returnValue(of({ success: true, data: { items: [], totalCount: 2 } }));

    service.refresh();

    expect(friends.getIncomingRequests).toHaveBeenCalledWith(1);
    expect(service.incoming()).toBe(2);
  });

  it('keeps the last count when loading fails', () => {
    service.set(3);
    friends.getIncomingRequests.and.returnValue(throwError(() => new Error('offline')));

    service.refresh();

    expect(service.incoming()).toBe(3);
  });

  it('never goes below zero', () => {
    service.set(-1);

    expect(service.incoming()).toBe(0);
  });
});
