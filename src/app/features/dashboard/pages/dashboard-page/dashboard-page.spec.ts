import { Component, provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DashboardPage, REMOTE_MODULE_LOADER, RemoteModuleLoader } from './dashboard-page';

@Component({ selector: 'app-fake-tasks', template: '<p>Fake tasks widget</p>' })
class FakeTasksWidget {}

@Component({ selector: 'app-fake-upcoming', template: '<p>Fake upcoming widget</p>' })
class FakeUpcomingWidget {}

const MODULES: Record<string, Record<string, unknown>> = {
  './TasksWidget': { TasksWidgetComponent: FakeTasksWidget },
  './UpcomingEventsWidget': { UpcomingEventsWidgetComponent: FakeUpcomingWidget },
};

describe('DashboardPage', () => {
  const setup = async (loader: RemoteModuleLoader): Promise<ComponentFixture<DashboardPage>> => {
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [provideZonelessChangeDetection(), { provide: REMOTE_MODULE_LOADER, useValue: loader }],
    }).compileComponents();

    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    // Let the loader promises (including .catch handlers) settle before rendering.
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const slot = (fixture: ComponentFixture<DashboardPage>, key: string): HTMLElement =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-widget="${key}"]`)!;

  it('loads Tasks and Upcoming from planning-mfe and renders both slots', async () => {
    const loader = jasmine.createSpy('loader').and.callFake((_remote: string, exposed: string) =>
      Promise.resolve(MODULES[exposed]),
    );

    const fixture = await setup(loader);

    expect(loader).toHaveBeenCalledWith('planning-mfe', './TasksWidget');
    expect(loader).toHaveBeenCalledWith('planning-mfe', './UpcomingEventsWidget');
    expect(slot(fixture, 'tasks').textContent).toContain('Fake tasks widget');
    expect(slot(fixture, 'upcoming').textContent).toContain('Fake upcoming widget');
  });

  it('shows a skeleton per slot while loading', async () => {
    const fixture = await setup(() => new Promise(() => undefined));

    expect(slot(fixture, 'tasks').querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(slot(fixture, 'upcoming').querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('shows an error card for a failed remote and keeps the other slot working', async () => {
    const fixture = await setup((_remote, exposed) =>
      exposed === './TasksWidget' ? Promise.reject(new Error('remote down')) : Promise.resolve(MODULES[exposed]),
    );

    expect(slot(fixture, 'tasks').querySelector('cxs-alert')?.textContent).toContain("couldn't be loaded");
    expect(slot(fixture, 'upcoming').textContent).toContain('Fake upcoming widget');
    expect(slot(fixture, 'upcoming').querySelector('cxs-alert')).toBeNull();
  });

  it('lays the widgets out in a two-column md grid', async () => {
    const fixture = await setup((_remote, exposed) => Promise.resolve(MODULES[exposed]));

    const grid = (fixture.nativeElement as HTMLElement).querySelector('.grid')!;
    expect(grid.classList).toContain('md:grid-cols-2');
  });
});
