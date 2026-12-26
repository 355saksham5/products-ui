import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  PLATFORM_ID,
} from '@angular/core';

import { isPlatformBrowser } from '@angular/common';
import { Router, RouterLink, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, startWith, map } from 'rxjs';

import { SITE_CONFIG } from '../../core/config/site.config';
import { LoginDialogComponent } from '../login/login-dialog';
import { TokenService } from '../../core/auth/token.service';
import { AuthorizationService } from '../../core/auth/authorization.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterLink, LoginDialogComponent],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class HeaderComponent implements OnInit {
  protected readonly config = SITE_CONFIG;

  protected isAdmin = false;

  protected readonly isLoginDialogOpen = signal(false);

  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly tokenService = inject(TokenService);
  private readonly authorizationService =
    inject(AuthorizationService);

  /**
   * Reactive authentication state.
   */
  protected readonly isAuthenticated =
    this.tokenService.isAuthenticated;

  /**
   * Displays the authenticated user's first name.
   */
  protected readonly firstName = computed(() => {
    if (!this.isAuthenticated()) {
      return null;
    }

    return this.authorizationService.getFirstName();
  });

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter(
        (event): event is NavigationEnd =>
          event instanceof NavigationEnd
      ),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  protected readonly isAdminPage = computed(() =>
    this.currentUrl().startsWith('/admin')
  );

  protected readonly navigationLabel = computed(() =>
    this.isAdminPage() ? 'Customer View' : 'Admin View'
  );

  protected readonly navigationUrl = computed(() =>
    this.isAdminPage() ? '/home' : '/admin/inventory'
  );

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.updateAdminAccess();

    // Do not show login dialog if the user is already logged in.
    if (!this.tokenService.hasSession()) {
      this.openLoginPromptOnce();
    }
  }

  /**
   * Uses centralized authorization logic to identify Admin users.
   */
  private updateAdminAccess(): void {
    this.isAdmin = this.authorizationService.isAdmin();
  }

  /**
   * Opens the login dialog only once per browser tab visit
   * when no access token is available.
   */
  private openLoginPromptOnce(): void {
    const promptKey = 'puneet_traders_login_prompt_seen';

    if (sessionStorage.getItem(promptKey)) {
      return;
    }

    sessionStorage.setItem(promptKey, 'true');
    this.isLoginDialogOpen.set(true);
  }

  /**
   * Opens login only when the user is not authenticated.
   */
  protected onAccountClick(): void {
    if (!this.isAuthenticated()) {
      this.openLoginDialog();
    }
  }

  protected openLoginDialog(): void {
    this.isLoginDialogOpen.set(true);
  }

  protected closeLoginDialog(): void {
    this.isLoginDialogOpen.set(false);

    // Recheck role after login.
    this.updateAdminAccess();
  }
}
