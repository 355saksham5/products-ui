import {
  Component,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HOME_BANNERS } from '../../features/home/data/home-banners.data';

@Component({
  selector: 'app-herobanner',
  standalone: true,
  templateUrl: './hero-banner.html',
  styleUrl: './hero-banner.css',
})
export class HerobannerComponent implements OnInit, OnDestroy {
  private readonly platformId = inject(PLATFORM_ID);
  private slideInterval?: ReturnType<typeof setInterval>;

  protected readonly banners = HOME_BANNERS
    .filter((banner) => banner.active)
    .slice()
    .sort((a, b) => a.order - b.order);

  protected readonly carouselSlides = this.banners.length > 1
    ? [
        {
          key: 'clone-last',
          banner: this.banners[this.banners.length - 1],
        },
        ...this.banners.map((banner) => ({
          key: banner.id,
          banner,
        })),
        {
          key: 'clone-first',
          banner: this.banners[0],
        },
      ]
    : this.banners.map((banner) => ({
        key: banner.id,
        banner,
      }));

  protected readonly activeIndex = signal(
    this.banners.length > 1 ? 1 : 0
  );

  protected readonly transitionEnabled = signal(true);

  protected get currentBannerIndex(): number {
    const index = this.activeIndex();

    if (index === 0) {
      return this.banners.length - 1;
    }

    if (index === this.banners.length + 1) {
      return 0;
    }

    return index - 1;
  }

  ngOnInit(): void {
    this.startAutoSlide();
  }

  ngOnDestroy(): void {
    this.stopAutoSlide();
  }

  protected nextSlide(): void {
    if (this.banners.length <= 1) return;

    const index = this.activeIndex();

    // Recover if the previous transition reset was missed.
    if (index >= this.banners.length + 1) {
      this.resetPosition(1);
    } else {
      this.activeIndex.set(index + 1);
    }

    this.restartAutoSlide();
  }

  protected previousSlide(): void {
    if (this.banners.length <= 1) return;

    const index = this.activeIndex();

    // Recover if the previous transition reset was missed.
    if (index <= 0) {
      this.resetPosition(this.banners.length);
    } else {
      this.activeIndex.set(index - 1);
    }

    this.restartAutoSlide();
  }

  protected goToSlide(index: number): void {
    if (
      index < 0 ||
      index >= this.banners.length
    ) {
      return;
    }

    this.activeIndex.set(index + 1);
    this.restartAutoSlide();
  }

  protected onTransitionEnd(event: TransitionEvent): void {
    if (
      event.target !== event.currentTarget ||
      event.propertyName !== 'transform'
    ) {
      return;
    }

    const index = this.activeIndex();

    if (index === this.banners.length + 1) {
      this.resetPosition(1);
    } else if (index === 0) {
      this.resetPosition(this.banners.length);
    }
  }

  protected pauseAutoSlide(): void {
    this.stopAutoSlide();
  }

  protected resumeAutoSlide(): void {
    this.startAutoSlide();
  }

  private resetPosition(index: number): void {
    this.transitionEnabled.set(false);
    this.activeIndex.set(index);

    if (!isPlatformBrowser(this.platformId)) return;

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.transitionEnabled.set(true);
      });
    });
  }

  private startAutoSlide(): void {
    if (
      !isPlatformBrowser(this.platformId) ||
      this.banners.length <= 1 ||
      this.slideInterval
    ) {
      return;
    }

    this.slideInterval = setInterval(() => {
      const index = this.activeIndex();

      // Never allow the carousel index to grow indefinitely.
      if (index >= this.banners.length + 1) {
        this.resetPosition(1);
        return;
      }

      this.activeIndex.set(index + 1);
    }, 2000);
  }

  private stopAutoSlide(): void {
    if (this.slideInterval) {
      clearInterval(this.slideInterval);
      this.slideInterval = undefined;
    }
  }

  private restartAutoSlide(): void {
    this.stopAutoSlide();
    this.startAutoSlide();
  }
}
