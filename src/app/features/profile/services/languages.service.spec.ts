import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { LanguagesMock } from './languages.mock';
import { LanguagesService } from './languages.service';

describe('LanguagesService', () => {
  const endpoint = `${environment.apiBaseUrl}/api/languages`;
  let service: LanguagesService;
  let http: HttpTestingController;
  let originalTestMode: boolean;

  beforeEach(() => {
    originalTestMode = environment.testMode;
    environment.testMode = false;

    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(LanguagesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    environment.testMode = originalTestMode;
  });

  it('lists the current user languages from the me route without a user id', () => {
    service.getMyLanguages().subscribe((response) => expect(response.data?.items?.length).toBe(0));

    const request = http.expectOne(`${endpoint}/me`);
    expect(request.request.method).toBe('GET');
    expect(request.request.url).not.toContain('userId');
    request.flush({ success: true, data: { items: [] } });
  });

  it('creates with POST and sends the command body without a user id', () => {
    const command = { name: 'Malay', level: 'Native' };
    service.createLanguage(command).subscribe();

    const request = http.expectOne(endpoint);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(command);
    expect(request.request.body.userId).toBeUndefined();
    request.flush({ success: true });
  });

  it('updates with PATCH on the record id', () => {
    const command = { id: 'abc', level: 'Fluent' };
    service.updateLanguage('abc', command).subscribe();

    const request = http.expectOne(`${endpoint}/abc`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(command);
    request.flush({ success: true });
  });

  it('deletes with DELETE on the record id', () => {
    service.deleteLanguage('abc').subscribe();

    const request = http.expectOne(`${endpoint}/abc`);
    expect(request.request.method).toBe('DELETE');
    request.flush({ success: true });
  });

  it('uses the mock for the current user in test mode', async () => {
    environment.testMode = true;
    const mock = TestBed.inject(LanguagesMock);
    spyOn(mock, 'getMyLanguages').and.callThrough();

    const response = await firstValueFrom(service.getMyLanguages());

    expect(mock.getMyLanguages).toHaveBeenCalled();
    expect(response.data?.items?.every((item) => item.userId === 'user-1')).toBeTrue();
    http.expectNone(`${endpoint}/me`);
  });
});
