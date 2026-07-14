import { Route } from '@angular/router';
import { ProfileIntakeComponent } from './profile/profile-intake.component';

export const appRoutes: Route[] = [
  { path: '', component: ProfileIntakeComponent },
  { path: 'profile', component: ProfileIntakeComponent },
];
