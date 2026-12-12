import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  selector: 'app-searchbar',
  standalone: true,
  templateUrl: './searchbar.html',
  styleUrl: './searchbar.css',
})
export class SearchbarComponent {
  @Output() readonly searchSubmitted = new EventEmitter<string>();

  protected submitSearch(value: string): void {
    const query = value.trim();

    if (query) {
      this.searchSubmitted.emit(query);
    }
  }
}
