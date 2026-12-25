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

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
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

    // App initializer runs before this component is created.
    // Therefore, the access token has already been restored if
    // a valid refresh cookie exists.
    if (!this.tokenService.getAccessToken()) {
      this.openLoginPromptOnce();
    }
  }

  /**
   * Reads the role from the JWT.
   * This controls UI visibility only; backend authorization
   * must still protect admin APIs and routes.
   */
  private updateAdminAccess(): void {
    const token = this.tokenService.getAccessToken();

    if (!token) {
      this.isAdmin = false;
      return;
    }

    try {
      const payload = token.split('.')[1];

      if (!payload) {
        this.isAdmin = false;
        return;
      }

      const normalizedPayload = payload
        .replace(/-/g, '+')
        .replace(/_/g, '/');

      const decodedPayload = atob(
        normalizedPayload.padEnd(
          normalizedPayload.length + (4 - normalizedPayload.length % 4) % 4,
          '='
        )
      );

      const claims = JSON.parse(decodedPayload);

      const roleClaim =
        claims.role ??
        claims.roles ??
        claims['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];

      const roles: string[] = Array.isArray(roleClaim)
        ? roleClaim
        : typeof roleClaim === 'string'
          ? [roleClaim]
          : [];

      this.isAdmin = roles.some(
        (role) => role.trim().toLowerCase() === 'admin'
      );
    } catch {
      this.isAdmin = false;
    }
  }

  /**
   * Opens the login dialog only once per browser tab visit,
   * and only when no access token is available.
   */
  private openLoginPromptOnce(): void {
    const promptKey = 'puneet_traders_login_prompt_seen';

    if (sessionStorage.getItem(promptKey)) {
      return;
    }

    sessionStorage.setItem(promptKey, 'true');
    this.isLoginDialogOpen.set(true);
  }

  protected openLoginDialog(): void {
    this.isLoginDialogOpen.set(true);
  }

  protected closeLoginDialog(): void {
    this.isLoginDialogOpen.set(false);

    // Recheck in case login completed before the dialog closed.
    this.updateAdminAccess();
  }
}
