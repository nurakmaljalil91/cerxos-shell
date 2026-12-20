import { ChangeDetectionStrategy, Component, computed, effect, inject, OnInit, Signal, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { HeroIconHelperPipe } from '../../pipes/hero-icon-helper.pipe';
import { heroIconHelper } from '../../functions/hero-icon-helper.fx';
import { LayoutNotifications } from '../layout-notifications/layout-notifications';
import { LayoutProfileMenu } from '../layout-profile-menu/layout-profile-menu';
import { UserSessionService } from '../../../core/services/user-session.service';
import { NgOptimizedImage } from '@angular/common';
import { CxsBadgeComponent, CxsButtonComponent, CxsDialogComponent } from 'cerxos-ui';
import { OnboardingService } from '../../../core/services/onboarding.service';
import { FriendRequestsCountService } from '../../../features/friends/services/friend-requests-count.service';

type NavigationItem = {
  label: string;
  route?: string;
  icon?: string[];
  requiredRoles?: string[];
  requiredPermissions?: string[];
  /** Highlight only on an exact URL match, e.g. a parent route whose siblings are other pages. */
  exact?: boolean;
  children?: NavigationItem[];
  /** A count shown next to the label when above zero, with its accessible description. */
  badge?: { count: Signal<number>; label: (count: number) => string };
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-application-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    HeroIconHelperPipe,
    LayoutNotifications,
    LayoutProfileMenu,
    NgOptimizedImage,
    CxsBadgeComponent,
    CxsButtonComponent,
    CxsDialogComponent,
  ],
  templateUrl: './application-layout.html',
  styleUrl: './application-layout.css',
})
export class ApplicationLayout implements OnInit {
  readonly collapsed = signal<boolean>(false);
  readonly drawerOpened = signal<boolean>(false);
  private userSessionService = inject(UserSessionService);
  private readonly onboardingService = inject(OnboardingService);
  private readonly router = inject(Router);
  private readonly friendRequests = inject(FriendRequestsCountService);
  readonly welcomeOpen = this.onboardingService.welcomeOpen;
  readonly expandedGroups = signal<Record<string, boolean>>({
    'Manage Identity': false,
    Planning: false,
  });

  navigations: NavigationItem[] = [
    { label: 'Dashboard', route: '/', icon: heroIconHelper('home') },
    {
      label: 'Manage Identity',
      icon: heroIconHelper('user-group'),
      requiredRoles: ['Admin'],
      children: [
        { label: 'Users', route: '/identity/users', icon: heroIconHelper('user-group') },
        { label: 'Groups', route: '/identity/groups', icon: heroIconHelper('user-group') },
        { label: 'Roles', route: '/identity/roles', icon: heroIconHelper('user') },
        {
          label: 'Permissions',
          route: '/identity/permissions',
          icon: heroIconHelper('cog-6-tooth'),
        },
      ],
    },
    { label: 'Profile', route: '/profile', icon: heroIconHelper('user') },
    {
      label: 'Friends',
      route: '/friends',
      icon: heroIconHelper('user-group'),
      badge: {
        count: this.friendRequests.incoming,
        label: (count) => `${count} pending friend ${count === 1 ? 'request' : 'requests'}`,
      },
    },
    {
      label: 'Planning',
      icon: heroIconHelper('calendar'),
      requiredRoles: ['Admin', 'User'],
      children: [
        { label: 'Calendar', route: '/planning', icon: heroIconHelper('calendar'), exact: true },
        { label: 'Lists', route: '/planning/lists', icon: heroIconHelper('list-bullet') },
        {
          label: 'Manage Calendar',
          route: '/planning/manage-calendar',
          icon: heroIconHelper('cog-6-tooth'),
          requiredRoles: ['Admin'],
        },
      ],
    },
    { label: 'Financial', route: '/financial', icon: heroIconHelper('banknotes') },
    { label: 'Habits', route: '/habits', icon: heroIconHelper('check-circle') },
    { label: 'Files', route: '/files', icon: heroIconHelper('folder'), requiredRoles: ['Admin'] },
    { label: 'Settings', route: '/settings', icon: heroIconHelper('cog-6-tooth') },
  ];

  readonly filteredNavigations = computed(() =>
    this.navigations
      .map((item) => {
        if (!this.canAccess(item)) {
          return null;
        }
        if (!item.children?.length) {
          return item;
        }
        const children = item.children.filter((child) => this.canAccess(child));
        if (!children.length) {
          return null;
        }
        return { ...item, children };
      })
      .filter((item): item is NavigationItem => !!item),
  );

  private saveCollapsedStateEffect = effect(() => {
    localStorage.setItem('sidebar:collapsed', this.collapsed() ? '1' : '0');
  });

  constructor() {
    const saveDrawerState = localStorage.getItem('sidebar:collapsed');
    if (saveDrawerState !== null) {
      this.collapsed.set(saveDrawerState === '1');
    }
  }

  ngOnInit(): void {
    this.friendRequests.refresh();
  }

  toggleSidebar(): void {
    this.collapsed.update((value) => !value);
    if (this.collapsed()) {
      this.collapseAllGroups();
    }
  }

  openDrawer(): void {
    this.drawerOpened.set(true);
  }

  closeDrawer(): void {
    this.drawerOpened.set(false);
  }

  continueProfileSetup(): void {
    this.onboardingService.continueToProfile();
    void this.router.navigate(['/profile']).then((navigated) => {
      if (!navigated) {
        this.onboardingService.clear();
      }
    });
  }

  toggleGroup(label: string): void {
    this.expandedGroups.update((state) => ({
      ...state,
      [label]: !this.isGroupExpanded(label),
    }));
    if (this.collapsed()) {
      this.toggleSidebar();
    }
  }

  isGroupExpanded(label: string): boolean {
    const state = this.expandedGroups();
    if (Object.prototype.hasOwnProperty.call(state, label)) {
      return state[label];
    }
    return true;
  }

  private collapseAllGroups(): void {
    const groups = this.expandedGroups();
    const nextState: Record<string, boolean> = {};
    for (const key of Object.keys(groups)) {
      nextState[key] = false;
    }
    this.expandedGroups.set(nextState);
  }

  private canAccess(item: NavigationItem): boolean {
    if (item.requiredRoles?.length && !this.userSessionService.hasAnyRole(item.requiredRoles)) {
      return false;
    }
    return !(
      item.requiredPermissions?.length &&
      !this.userSessionService.hasAnyPermission(item.requiredPermissions)
    );
  }
}
