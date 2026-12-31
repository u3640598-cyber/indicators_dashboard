export type VersionEntry = {
  version: string;
  name: string;
  releasedAt: string;
  commit?: string;
  summary: string;
  highlights: string[];
};

export type VersionBundle = {
  current: string;
  repoUrl: string;
  releasesUrl: string;
  versions: VersionEntry[];
};
