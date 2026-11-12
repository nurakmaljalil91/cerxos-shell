import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SettingsPage } from './settings-page';
import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import {
  BaseResponseOfPaginatedEnumerableOfUserPreferenceDto,
  BaseResponseOfUserDto,
  BaseResponseOfUserPreferenceDto,
} from '../../../../shared/models/model';
import { AuthenticationService } from '../../../../core/services/authentication.service';
import { UserSessionService } from '../../../../core/services/user-session.service';
import { UsersService } from '../../../identity/services/users.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { PersonalAccessTokensService } from '../../services/personal-access-tokens.service';
import { detectBrowserTimeZone } from './settings-page.preferences';

describe('SettingsPage', () => {
  let component: SettingsPage;
  let fixture: ComponentFixture<SettingsPage>;
  const sessionSignal = signal({ user: { id: 'user-1' }, preferences: [] });
  const userSessionServiceStub = {
    session: sessionSignal,
    setPreference: jasmine.createSpy('setPreference'),
  };
  let authenticationServiceSpy: jasmine.SpyObj<Pick<AuthenticationService, 'refreshTokens'>>;
  let usersServiceSpy: jasmine.SpyObj<Pick<UsersService, 'getMyUser'>>;
  let userPreferencesServiceSpy: jasmine.SpyObj<
    Pick<
      UserPreferencesService,
      'getMyUserPreferences' | 'createUserPreference' | 'updateUserPreference'
    >
  >;

  beforeEach(async () => {
    const userResponse: BaseResponseOfUserDto = {
      success: true,
      data: {
        id: 'user-1',
        username: 'admin',
        email: 'admin@cerxos.dev',
        phoneNumber: '+1 555 0100',
      },
    };
    const preferencesResponse: BaseResponseOfPaginatedEnumerableOfUserPreferenceDto = {
      success: true,
      data: {
        items: [],
        totalCount: 0,
      },
    };

    authenticationServiceSpy = jasmine.createSpyObj('AuthenticationService', ['refreshTokens']);
    authenticationServiceSpy.refreshTokens.and.returnValue(of({ success: true }));

    usersServiceSpy = jasmine.createSpyObj('UsersService', ['getMyUser']);
    usersServiceSpy.getMyUser.and.returnValue(of(userResponse));

    userPreferencesServiceSpy = jasmine.createSpyObj('UserPreferencesService', [
      'getMyUserPreferences',
      'createUserPreference',
      'updateUserPreference',
    ]);
    userPreferencesServiceSpy.getMyUserPreferences.and.returnValue(of(preferencesResponse));
    userPreferencesServiceSpy.createUserPreference.and.returnValue(
      of({
        success: true,
        data: {
          id: 'pref-created',
          userId: 'user-1',
          key: 'ui.language',
          value: 'en',
        },
      }),
    );
    userPreferencesServiceSpy.updateUserPreference.and.returnValue(
      of({
        success: true,
        data: {
          id: 'pref-updated',
          userId: 'user-1',
          key: 'ui.language',
          value: 'en',
        },
      }),
    );

    const personalAccessTokensServiceSpy = jasmine.createSpyObj('PersonalAccessTokensService', [
      'getScopes',
      'getMyTokens',
    ]);
    personalAccessTokensServiceSpy.getScopes.and.returnValue(of({ success: true, data: [] }));
    personalAccessTokensServiceSpy.getMyTokens.and.returnValue(of({ success: true, data: [] }));

    await TestBed.configureTestingModule({
      imports: [SettingsPage],
      providers: [
        provideZonelessChangeDetection(),
        { provide: UsersService, useValue: usersServiceSpy },
        { provide: UserPreferencesService, useValue: userPreferencesServiceSpy },
        { provide: PersonalAccessTokensService, useValue: personalAccessTokensServiceSpy },
        { provide: UserSessionService, useValue: userSessionServiceStub },
        { provide: AuthenticationService, useValue: authenticationServiceSpy },
        { provide: TranslocoService, useValue: jasmine.createSpyObj('TranslocoService', ['setActiveLang']) },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    userSessionServiceStub.setPreference.calls.reset();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load current user preferences into the form', () => {
    expect(userPreferencesServiceSpy.getMyUserPreferences).toHaveBeenCalledWith({
      page: 1,
      total: 100,
      sortBy: 'key',
      descending: false,
    });
  });

  it('should load current user account details into the account form', () => {
    expect(usersServiceSpy.getMyUser).toHaveBeenCalled();
    expect(component.accountForm.controls.username.disabled).toBeTrue();
    expect(component.accountValues()).toEqual({
      username: 'admin',
      email: 'admin@cerxos.dev',
      phoneNumber: '+1 555 0100',
    });
  });

  it('should reflect currency format and theme preferences from the API', () => {
    const preferencesResponse: BaseResponseOfPaginatedEnumerableOfUserPreferenceDto = {
      success: true,
      data: {
        items: [
          { id: 'pref-currency', userId: 'user-1', key: 'ui.currencyFormat', value: 'myr' },
          { id: 'pref-theme', userId: 'user-1', key: 'theme', value: 'dark' },
        ],
        totalCount: 2,
      },
    };

    userPreferencesServiceSpy.getMyUserPreferences.and.returnValue(of(preferencesResponse));

    component.onReloadPreferences();

    expect(component.preferencesForm.controls.currencyFormat.value).toBe('myr');
    expect(component.preferencesForm.controls.theme.value).toBe('dark');
    expect(component.preferenceValues().currencyFormat).toBe('myr');
    expect(component.preferenceValues().theme).toBe('dark');
  });

  it('should update an existing preference when changed', () => {
    const preferencesResponse: BaseResponseOfPaginatedEnumerableOfUserPreferenceDto = {
      success: true,
      data: {
        items: [{ id: 'pref-1', userId: 'user-1', key: 'ui.language', value: 'en' }],
        totalCount: 1,
      },
    };
    const updateResponse: BaseResponseOfUserPreferenceDto = {
      success: true,
      data: { id: 'pref-1', userId: 'user-1', key: 'ui.language', value: 'fr' },
    };

    userPreferencesServiceSpy.getMyUserPreferences.and.returnValue(of(preferencesResponse));
    userPreferencesServiceSpy.updateUserPreference.and.returnValue(of(updateResponse));

    component.onReloadPreferences();
    component.preferencesForm.controls.language.setValue('fr');

    expect(userPreferencesServiceSpy.updateUserPreference).toHaveBeenCalledWith('pref-1', {
      id: 'pref-1',
      key: 'ui.language',
      value: 'fr',
    });
  });

  it('should create a missing preference when changed', () => {
    const createResponse: BaseResponseOfUserPreferenceDto = {
      success: true,
      data: { id: 'pref-new', userId: 'user-1', key: 'ui.defaultLanding', value: 'planning' },
    };

    userPreferencesServiceSpy.createUserPreference.and.returnValue(of(createResponse));

    component.preferencesForm.controls.defaultLanding.setValue('planning');

    expect(userPreferencesServiceSpy.createUserPreference).toHaveBeenCalledWith({
      userId: 'user-1',
      key: 'ui.defaultLanding',
      value: 'planning',
    });
  });

  it('should update theme using the shell theme preference key', () => {
    const preferencesResponse: BaseResponseOfPaginatedEnumerableOfUserPreferenceDto = {
      success: true,
      data: {
        items: [{ id: 'pref-theme', userId: 'user-1', key: 'theme', value: 'light' }],
        totalCount: 1,
      },
    };
    const updateResponse: BaseResponseOfUserPreferenceDto = {
      success: true,
      data: { id: 'pref-theme', userId: 'user-1', key: 'theme', value: 'system' },
    };

    userPreferencesServiceSpy.getMyUserPreferences.and.returnValue(of(preferencesResponse));
    userPreferencesServiceSpy.updateUserPreference.and.returnValue(of(updateResponse));

    component.onReloadPreferences();
    component.preferencesForm.controls.theme.setValue('system');

    expect(userSessionServiceStub.setPreference).toHaveBeenCalledWith('theme', 'system');
    expect(userPreferencesServiceSpy.updateUserPreference).toHaveBeenCalledWith('pref-theme', {
      id: 'pref-theme',
      key: 'theme',
      value: 'system',
    });
  });

  it('should suggest the browser time zone without saving it when none is saved', () => {
    expect(component.preferencesForm.controls.timeZone.value).toBe(detectBrowserTimeZone());
    expect(component.timeZoneOptions()).toContain(detectBrowserTimeZone());
    expect(userPreferencesServiceSpy.createUserPreference).not.toHaveBeenCalled();
    expect(userPreferencesServiceSpy.updateUserPreference).not.toHaveBeenCalled();
  });

  it('should load the saved time zone preference', () => {
    userPreferencesServiceSpy.getMyUserPreferences.and.returnValue(
      of({
        success: true,
        data: {
          items: [{ id: 'pref-tz', userId: 'user-1', key: 'timezone', value: 'Asia/Kuala_Lumpur' }],
          totalCount: 1,
        },
      }),
    );

    component.onReloadPreferences();

    expect(component.preferencesForm.controls.timeZone.value).toBe('Asia/Kuala_Lumpur');
    expect(component.timeZoneOptions()).toContain('Asia/Kuala_Lumpur');
  });

  it('should save the time zone under the timezone key and refresh the access token', () => {
    userPreferencesServiceSpy.createUserPreference.and.returnValue(
      of({
        success: true,
        data: { id: 'pref-tz', userId: 'user-1', key: 'timezone', value: 'Asia/Singapore' },
      }),
    );

    component.preferencesForm.controls.timeZone.setValue('Asia/Singapore');

    expect(userPreferencesServiceSpy.createUserPreference).toHaveBeenCalledWith({
      userId: 'user-1',
      key: 'timezone',
      value: 'Asia/Singapore',
    });
    expect(authenticationServiceSpy.refreshTokens).toHaveBeenCalledTimes(1);
  });

  it('should not refresh the access token when saving other preferences', () => {
    component.preferencesForm.controls.defaultLanding.setValue('planning');

    expect(authenticationServiceSpy.refreshTokens).not.toHaveBeenCalled();
  });

  describe('layout', () => {
    const sectionOrder = (): string[] => {
      const host: HTMLElement = fixture.nativeElement;
      const stack = host.querySelector('cxs-card')?.parentElement;
      return Array.from(stack?.children ?? []).map((element) =>
        element.tagName.toLowerCase() === 'cxs-card'
          ? (element.getAttribute('ariaLabel') ?? '')
          : element.tagName.toLowerCase(),
      );
    };

    it('should stack every section in a single column in the expected order', () => {
      expect(sectionOrder()).toEqual([
        'Account settings',
        'Preferences',
        'Notifications',
        'Security',
        'app-personal-access-tokens',
        'Danger zone',
      ]);
    });

    it('should not render a Workspace section', () => {
      const host: HTMLElement = fixture.nativeElement;
      const labels = Array.from(host.querySelectorAll('cxs-card')).map((card) =>
        card.getAttribute('ariaLabel'),
      );

      expect(labels).not.toContain('Workspace');
      expect(host.textContent).not.toContain('Workspace name');
    });

    it('should describe the page as managing profile details, preferences, and security', () => {
      const host: HTMLElement = fixture.nativeElement;
      const subtitle = host.querySelector('h1')?.nextElementSibling;

      expect(subtitle?.textContent?.trim()).toBe(
        'Manage profile details, preferences, and security.',
      );
    });
  });
});
