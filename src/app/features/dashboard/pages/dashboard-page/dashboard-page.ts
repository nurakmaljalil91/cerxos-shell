import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  InjectionToken,
  OnInit,
  signal,
  Type,
} from '@angular/core';
import { loadRemoteModule } from '@angular-architects/native-federation';
import { CxsAlertComponent } from 'cerxos-ui';

/** Loads an exposed module from a federated remote. Injectable so tests can replace it. */
export type RemoteModuleLoader = (remoteName: string, exposedModule: string) => Promise<Record<string, unknown>>;

export const REMOTE_MODULE_LOADER = new InjectionToken<RemoteModuleLoader>('REMOTE_MODULE_LOADER', {
  providedIn: 'root',
  factory: (): RemoteModuleLoader => (remoteName, exposedModule) => loadRemoteModule(remoteName, exposedModule),
});

/** State of one remote widget slot: loading, loaded component, or failed. */
export type WidgetSlot =
  | { status: 'loading' }
  | { status: 'ready'; component: Type<unknown> }
  | { status: 'error' };

type WidgetDefinition = {
  key: string;
  label: string;
  remote: string;
  exposed: string;
  exportName: string;
};

const WIDGETS: readonly WidgetDefinition[] = [
  {
    key: 'tasks',
    label: 'Tasks',
    remote: 'planning-mfe',
    exposed: './TasksWidget',
    exportName: 'TasksWidgetComponent',
  },
  {
    key: 'upcoming',
    label: 'Upcoming',
    remote: 'planning-mfe',
    exposed: './UpcomingEventsWidget',
    exportName: 'UpcomingEventsWidgetComponent',
  },
];

@Component({
  selector: 'app-dashboard-page',
  imports: [NgComponentOutlet, CxsAlertComponent],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage implements OnInit {
  private readonly loadRemote = inject(REMOTE_MODULE_LOADER);

  readonly widgets = WIDGETS;
  readonly slots = signal<Record<string, WidgetSlot>>(
    Object.fromEntries(WIDGETS.map((w) => [w.key, { status: 'loading' } as WidgetSlot])),
  );

  ngOnInit(): void {
    // The planning widgets use ViewEncapsulation.ShadowDom and ship their own styles, so no
    // loadRemoteStyles() call is needed (it would leak planning-mfe's global stylesheet into the
    // shell's document and break the shell's own Tailwind cascade layers).
    // Each slot loads independently, so one failed remote never blocks the other.
    for (const widget of WIDGETS) {
      this.loadRemote(widget.remote, widget.exposed)
        .then((m) => {
          const component = m[widget.exportName] as Type<unknown> | undefined;
          this.setSlot(widget.key, component ? { status: 'ready', component } : { status: 'error' });
        })
        .catch(() => this.setSlot(widget.key, { status: 'error' }));
    }
  }

  private setSlot(key: string, slot: WidgetSlot): void {
    this.slots.update((slots) => ({ ...slots, [key]: slot }));
  }
}
