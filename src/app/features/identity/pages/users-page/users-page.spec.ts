import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { of } from 'rxjs';

import { toLocalDateTime } from './local-date-time';
import { UsersPage } from './users-page';
import { UsersService } from '../../services/users.service';
import { RolesService } from '../../services/roles.service';
import { GroupsService } from '../../services/groups.service';
import {
  BaseResponseOfPaginatedEnumerableOfUserDto,
  BaseResponseOfUserDto,
} from '../../../../shared/models/model';

describe('UsersPage', () => {
  let component: UsersPage;
  let fixture: ComponentFixture<UsersPage>;
  let usersServiceSpy: jasmine.SpyObj<Pick<UsersService, 'getUsers' | 'updateUser' | 'getUserSessions' | 'getUserLoginAttempts'>>;
  let rolesServiceSpy: jasmine.SpyObj<Pick<RolesService, 'getRoles'>>;
  let groupsServiceSpy: jasmine.SpyObj<Pick<GroupsService, 'getGroups' | 'assignUserToGroup'>>;

  beforeEach(async () => {
    usersServiceSpy = jasmine.createSpyObj('UsersService', [
      'getUsers',
      'updateUser',
      'getUserSessions',
      'getUserLoginAttempts',
    ]);
    rolesServiceSpy = jasmine.createSpyObj('RolesService', ['getRoles']);
    groupsServiceSpy = jasmine.createSpyObj('GroupsService', ['getGroups', 'assignUserToGroup']);

    await TestBed.configureTestingModule({
      imports: [UsersPage],
      providers: [
        provideZonelessChangeDetection(),
        { provide: UsersService, useValue: usersServiceSpy },
        { provide: RolesService, useValue: rolesServiceSpy },
        { provide: GroupsService, useValue: groupsServiceSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(UsersPage);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    const response: BaseResponseOfPaginatedEnumerableOfUserDto = {
      success: true,
      data: {
        items: [],
        pageNumber: 1,
        totalPages: 1,
        totalCount: 0,
        hasPreviousPage: false,
        hasNextPage: false,
      },
    };

    usersServiceSpy.getUsers.and.returnValue(of(response));

    fixture.detectChanges();

    expect(usersServiceSpy.getUsers).toHaveBeenCalledWith({
      page: 1,
      total: 10,
      sortBy: 'username',
      descending: false,
      filter: undefined,
    });
    expect(component).toBeTruthy();
  });

  it('should open edit user dialog with the selected user', () => {
    const response: BaseResponseOfPaginatedEnumerableOfUserDto = {
      success: true,
      data: {
        items: [
          {
            id: '1',
            username: 'admin',
            email: 'admin@cerxos.dev',
            phoneNumber: '+1 555 0100',
            isLocked: true,
          },
        ],
        pageNumber: 1,
        totalPages: 1,
        totalCount: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      },
    };

    usersServiceSpy.getUsers.and.returnValue(of(response));

    fixture.detectChanges();
    component.onEditUser('1');

    expect(component.editUserOpen()).toBeTrue();
    expect(component.editingUserId()).toBe('1');
    expect(component.editUserForm.getRawValue()).toEqual({
      username: 'admin',
      email: 'admin@cerxos.dev',
      phoneNumber: '+1 555 0100',
      isLocked: true,
    });
  });

  it('should submit user updates', () => {
    const usersResponse: BaseResponseOfPaginatedEnumerableOfUserDto = {
      success: true,
      data: {
        items: [
          {
            id: '1',
            username: 'admin',
            email: 'admin@cerxos.dev',
            phoneNumber: '+1 555 0100',
            isLocked: false,
          },
        ],
        pageNumber: 1,
        totalPages: 1,
        totalCount: 1,
        hasPreviousPage: false,
        hasNextPage: false,
      },
    };
    const updateResponse: BaseResponseOfUserDto = {
      success: true,
      message: 'Updated.',
      data: {
        id: '1',
        username: 'admin-updated',
        email: 'admin.updated@cerxos.dev',
        phoneNumber: '+1 555 0199',
        isLocked: true,
      },
    };

    usersServiceSpy.getUsers.and.returnValue(of(usersResponse));
    usersServiceSpy.updateUser.and.returnValue(of(updateResponse));

    fixture.detectChanges();
    component.onEditUser('1');
    component.editUserForm.setValue({
      username: 'admin-updated',
      email: 'admin.updated@cerxos.dev',
      phoneNumber: '+1 555 0199',
      isLocked: true,
    });
    component.onSubmitEditUser();

    expect(usersServiceSpy.updateUser).toHaveBeenCalledWith('1', {
      id: '1',
      username: 'admin-updated',
      email: 'admin.updated@cerxos.dev',
      phoneNumber: '+1 555 0199',
      isLocked: true,
    });
    expect(component.editUserOpen()).toBeFalse();
    expect(usersServiceSpy.getUsers).toHaveBeenCalledTimes(2);
  });

  describe('sign-in activity', () => {
    const lastLoginAt = '2026-12-31T20:30:00Z';

    beforeEach(async () => {
      usersServiceSpy.getUsers.and.returnValue(
        of({
          success: true,
          data: {
            items: [
              { id: '1', username: 'admin', lastLoginAt },
              { id: '2', username: 'newcomer' },
            ],
            totalCount: 2,
          },
        }),
      );
      await fixture.whenStable();
    });

    it('should show the last login, or "Never"', () => {
      const rows = [...fixture.nativeElement.querySelectorAll('tbody tr')] as HTMLElement[];

      expect(rows[0].textContent).toContain(toLocalDateTime(lastLoginAt, ''));
      expect(rows[0].textContent).not.toContain('Never');
      expect(rows[1].textContent).toContain('Never');
    });

    it('should sort by last login', () => {
      const header = ([...fixture.nativeElement.querySelectorAll('th button')] as HTMLElement[]).find(
        (button) => button.textContent?.includes('Last login'),
      );

      header!.click();

      expect(usersServiceSpy.getUsers).toHaveBeenCalledWith(
        jasmine.objectContaining({ sortBy: 'lastLoginAt' }),
      );
    });

    it('should open and close the activity of the chosen user', async () => {
      usersServiceSpy.getUserSessions.and.returnValue(of({ success: true, data: { items: [] } }));
      usersServiceSpy.getUserLoginAttempts.and.returnValue(
        of({ success: true, data: { items: [] } }),
      );
      const buttonIn = (selector: string, text: string): HTMLElement | undefined =>
        ([...fixture.nativeElement.querySelectorAll(selector)] as HTMLElement[]).find((button) =>
          button.textContent?.trim().startsWith(text),
        );

      fixture.nativeElement.querySelector('button[aria-label="Open actions menu"]').click();
      await fixture.whenStable();
      buttonIn('button', 'Sign-in activity')!.click();
      await fixture.whenStable();

      expect(usersServiceSpy.getUserSessions).toHaveBeenCalledWith('1', 1, 5);
      expect(fixture.nativeElement.querySelector('[role="dialog"]')).not.toBeNull();

      buttonIn('[role="dialog"] button', 'Close')!.click();
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    });
  });
});
