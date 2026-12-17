import { Component } from '@angular/core';

import { HerobannerComponent } from '../../shared/hero-banner/hero-banner';
import { SearchbarComponent } from '../../shared/searchbar/searchbar';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    HerobannerComponent,
    SearchbarComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomeComponent {}
