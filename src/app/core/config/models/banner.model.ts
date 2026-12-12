export interface Banner {
  readonly id: string;
  readonly image: string;
  readonly alt: string;
  readonly link?: string;
  readonly active: boolean;
  readonly order: number;
}
