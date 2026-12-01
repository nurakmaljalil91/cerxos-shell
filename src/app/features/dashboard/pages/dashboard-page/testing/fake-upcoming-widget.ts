import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Stand-in for planning-mfe's UpcomingEventsWidgetComponent in dashboard tests. */
@Component({
  selector: 'app-fake-upcoming',
  template: '<p>Fake upcoming widget</p>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FakeUpcomingWidget {}
