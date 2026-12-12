
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './shared/header/header';
import { HerobannerComponent } from './shared/hero-banner/hero-banner';
import { SearchbarComponent } from './shared/searchbar/searchbar';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    RouterOutlet,
    HeaderComponent,
    HerobannerComponent,
    SearchbarComponent
],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
