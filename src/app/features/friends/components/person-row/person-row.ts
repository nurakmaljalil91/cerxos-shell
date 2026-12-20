import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CxsAvatarComponent } from 'cerxos-ui';
import { displayNameOf, PublicProfile } from '../../models/friends.models';

/** One user in a Friends page list: avatar, name linking to their profile, username, and projected actions. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-person-row',
  imports: [RouterLink, CxsAvatarComponent],
  template: `
    <div class="flex items-center gap-3 py-3">
      <cxs-avatar size="md" [alt]="''" [name]="name()" [src]="profile().imageUrl ?? undefined" />
      <div class="min-w-0 flex-1">
        <a
          class="block truncate font-medium hover:underline focus-visible:underline"
          data-testid="person-name"
          [routerLink]="['/friends', profile().userId]"
          >{{ name() }}</a
        >
        <p class="truncate text-sm text-gray-500 dark:text-gray-400">&#64;{{ profile().username }}</p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center justify-end gap-2">
        <ng-content />
      </div>
    </div>
  `,
})
export class PersonRow {
  /** The user to show. */
  readonly profile = input.required<PublicProfile>();

  /** The name to show: the display name, or else the username. */
  readonly name = computed(() => displayNameOf(this.profile()));
}
