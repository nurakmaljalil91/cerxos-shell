import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ApplicationLayout } from './application-layout';
import { provideZonelessChangeDetection, signal, WritableSignal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { UserSessionService } from '../../../core/services/user-session.service';
import { OnboardingService } from '../../../core/services/onboarding.service';
import { FriendRequestsCountService } from '../../../features/friends/services/friend-requests-count.service';

describe('ApplicationLayout', () => {
  let component: ApplicationLayout;
  let fixture: ComponentFixture<ApplicationLayout>;
  let userSessionSpy: jasmine.SpyObj<Pick<UserSessionService, 'hasAnyRole' | 'hasAnyPermission'>>;
  let isAdmin: WritableSignal<boolean>;
  let incomingRequests: WritableSignal<number>;
  let refreshSpy: jasmine.Spy;

  beforeEach(async () => {
    userSessionSpy = jasmine.createSpyObj('UserSessionService', ['hasAnyRole', 'hasAnyPermission']);
    Object.defineProperty(userSessionSpy, 'session', { value: signal(null) });
    isAdmin = signal(true);
    // Admins also hold the User role; everyone else is a plain User.
    userSessionSpy.hasAnyRole.and.callFake((roles) =>
      roles.some((role) => (isAdmin() ? ['Admin', 'User'] : ['User']).includes(role)),
    );
    userSessionSpy.hasAnyPermission.and.returnValue(true);
    incomingRequests = signal(0);
    refreshSpy = jasmine.createSpy('refresh');

    await TestBed.configureTestingModule({
      imports: [ApplicationLayout],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        { provide: UserSessionService, useValue: userSessionSpy },
        {
          provide: FriendRequestsCountService,
          useValue: { incoming: incomingRequests.asReadonly(), refresh: refreshSpy, set: (): void => undefined },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ApplicationLayout);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have default collapsed = false and drawerOpened = false', () => {
    expect(component.collapsed()).toBeFalse();
    expect(component.drawerOpened()).toBeFalse();
  });

  it('should define navigation items for dashboard, profile, and settings', () => {
    expect(component.navigations.length).toBe(9);
    expect(component.navigations[0].label).toBe('Dashboard');
    expect(component.navigations[1].label).toBe('Manage Identity');
    expect(component.navigations[2].label).toBe('Profile');
    expect(component.navigations[3].label).toBe('Friends');
    expect(component.navigations[3].route).toBe('/friends');
    expect(component.navigations[4].label).toBe('Planning');
    expect(component.navigations[5].label).toBe('Financial');
    expect(component.navigations[6].label).toBe('Habits');
    expect(component.navigations[6].route).toBe('/habits');
    expect(component.navigations[8].label).toBe('Settings');
    expect(component.navigations[1].requiredRoles).toEqual(['Admin']);
    expect(component.navigations[4].children?.map((item) => item.route)).toEqual([
      '/planning',
      '/planning/lists',
      '/planning/manage-calendar',
    ]);
    expect(component.navigations[1].children?.map((item) => item.route)).toEqual([
      '/identity/users',
      '/identity/groups',
      '/identity/roles',
      '/identity/permissions',
    ]);
  });

  it('should load the friend request count on start', () => {
    expect(refreshSpy).toHaveBeenCalled();
  });

  it('should show the incoming friend request count on the Friends entry', async () => {
    const friendsLink = (): HTMLAnchorElement =>
      Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>).find((a) =>
        a.textContent?.includes('Friends'),
      )!;
    expect(friendsLink().querySelector('[data-testid="nav-badge"]')).toBeNull();

    incomingRequests.set(2);
    fixture.detectChanges();
    await fixture.whenStable();

    const badge = friendsLink().querySelector('[data-testid="nav-badge"]');
    expect(badge?.textContent?.trim()).toBe('2');
    expect(friendsLink().textContent).toContain('2 pending friend requests');
  });

  it('should show Manage Identity for Admin users', () => {
    isAdmin.set(true);

    expect(component.filteredNavigations().some((item) => item.label === 'Manage Identity')).toBeTrue();
  });

  it('should hide Manage Identity for non-admin users', () => {
    isAdmin.set(false);

    expect(component.filteredNavigations().some((item) => item.label === 'Manage Identity')).toBeFalse();
  });

  it('shows Planning as one group with Calendar and Lists for users', () => {
    isAdmin.set(false);

    const planning = component.filteredNavigations().filter((item) => item.label === 'Planning');

    expect(planning.length).toBe(1);
    expect(planning[0].children?.map((item) => item.label)).toEqual(['Calendar', 'Lists']);
    expect(planning[0].children?.[0].route).toBe('/planning');
  });

  it('adds Manage Calendar to the Planning group for admins', () => {
    isAdmin.set(true);

    const planning = component.filteredNavigations().filter((item) => item.label === 'Planning');

    expect(planning.length).toBe(1);
    expect(planning[0].children?.map((item) => item.label)).toEqual(['Calendar', 'Lists', 'Manage Calendar']);
  });

  it('highlights Calendar only on an exact match so Lists does not light it up', () => {
    const planning = component.navigations.find((item) => item.label === 'Planning');

    expect(planning?.children?.find((item) => item.label === 'Calendar')?.exact).toBeTrue();
    expect(planning?.children?.find((item) => item.label === 'Lists')?.exact).toBeUndefined();
  });

  it('should toggle sidebar collapsed state', () => {
    const initial = component.collapsed();
    component.toggleSidebar();
    expect(component.collapsed()).toBe(!initial);
  });

  it('should open and close drawer', () => {
    component.openDrawer();
    expect(component.drawerOpened()).toBeTrue();

    component.closeDrawer();
    expect(component.drawerOpened()).toBeFalse();
  });

  it('continues from the welcome dialog to transient profile setup', () => {
    const onboarding = TestBed.inject(OnboardingService);
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.returnValue(Promise.resolve(true));
    onboarding.showWelcome();

    component.continueProfileSetup();

    expect(onboarding.welcomeOpen()).toBeFalse();
    expect(onboarding.consumeProfileSetup()).toBeTrue();
    expect(onboarding.consumeProfileSetup()).toBeFalse();
    expect(navigate).toHaveBeenCalledWith(['/profile']);
  });
});
