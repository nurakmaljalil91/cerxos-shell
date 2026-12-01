import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Stand-in for planning-mfe's TasksWidgetComponent in dashboard tests. */
@Component({
  selector: 'app-fake-tasks',
  template: '<p>Fake tasks widget</p>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FakeTasksWidget {}
