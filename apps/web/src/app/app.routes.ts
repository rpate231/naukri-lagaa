import { Route } from '@angular/router';
import { CriteriaInterviewComponent } from './criteria/criteria-interview.component';
import { ProfileIntakeComponent } from './profile/profile-intake.component';

export const appRoutes: Route[] = [
  { path: '', component: ProfileIntakeComponent },
  { path: 'profile', component: ProfileIntakeComponent },
  { path: 'criteria', component: CriteriaInterviewComponent },
];
