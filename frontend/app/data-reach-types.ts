export type DataReachReport = {
  id: string;
  provider: string;
  title: string;
  publishedDate: string;
  pages: number;
  quarter: string;
  reportType: string;
  fileName: string;
  publicFile: string;
  tags: string[];
  summary: {
    coreView: string;
    points: string[];
  };
  keyMetrics: {
    label: string;
    value: string;
  }[];
};

export type DataReachBundle = {
  meta: {
    provider: string;
    index: string;
    section: string;
    updatedAt: string;
    count: number;
    description: string;
  };
  reports: DataReachReport[];
};
