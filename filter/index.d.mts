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
export declare function createAccountFilter<T = any>(options?: {
  accountId?: string;
  getAccountId?: (post: T) => string;
}): SocialFilter<T>;
export declare function createTagFilter<T = any>(options?: {
  product?: string;
  stance?: string;
  horizon?: string;
  getTags?: (post: T) => { product: string; stance: string; horizon: string }[];
}): SocialFilter<T>;
