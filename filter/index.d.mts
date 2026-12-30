export interface SocialFilter<T = unknown> {
  id?: string;
  label?: string;
  description?: string;
  run: (posts: T[]) => T[];
}

export declare const defaultFilters: SocialFilter[];
export declare function passThrough<T>(posts: T[]): T[];
export declare const passThroughFilter: SocialFilter;
export declare function applyFilterPipeline<T>(posts: T[], filters?: SocialFilter<T>[]): T[];
