import type { ReportInsights, ReportSide, TagRow } from "../insights/tagging.ts";

export type ReportSourceKind = "demo" | "upload" | "api";

export type DataTagPair = {
  name: string;
  value: string;
};

export type DemoReport = {
  id: string;
  fileName: string;
  title: string;
  publishedDate: string | null;
  pages: number | null;
  reportType: string;
  origin: string;
  excerpt: string;
  publicFile?: string | null;
  summary?: ReportInsights["summary"];
  tags?: TagRow[];
  dataTags?: DataTagPair[];
  side?: ReportSide;
  department?: string;
  url?: string | null;
};

export type DemoReportBundle = {
  meta: { generatedAt: string; description: string; count: number };
  reports: DemoReport[];
};

export type LibraryReport = {
  id: string;
  title: string;
  fileName: string | null;
  publishedDate: string | null;
  pages: number | null;
  reportType: string;
  excerpt: string;
  text: string;
  fileUrl: string | null;
  fileKind: "pdf" | "text" | null;
  summary: ReportInsights["summary"] | null;
  tags: TagRow[] | null;
  dataTags: DataTagPair[];
  side: ReportSide | null;
  department: string | null;
  sourceKind: ReportSourceKind;
  sourceLabel: string;
  url: string | null;
  providedInstitution: string | null;
  addedAt: string;
};

export type ReportApiProvider = "demo" | "custom" | "fmp" | "alphavantage";
export type ReportAuthMode = "bearer" | "x-api-key" | "query-apikey" | "none";

export type ReportApiSettings = {
  provider: ReportApiProvider;
  apiName: string;
  endpoint: string;
  apiKey: string;
  authMode: ReportAuthMode;
  proxyUrl: string;
};

export const DEFAULT_REPORT_ENDPOINTS = {
  custom: "",
  fmp: "https://financialmodelingprep.com/stable/news/general-latest?limit=20",
  alphavantage: "https://www.alphavantage.co/query?function=NEWS_SENTIMENT&topics=financial_markets&limit=20",
} as const;

export const DEFAULT_REPORT_API_SETTINGS: ReportApiSettings = {
  provider: "demo",
  apiName: "本网站",
  endpoint: "",
  apiKey: "",
  authMode: "bearer",
  proxyUrl: "",
};

export type RawReportInput = {
  title: string;
  text: string;
  fileName?: string | null;
  publishedDate?: string | null;
  pages?: number | null;
  reportType?: string | null;
  url?: string | null;
  providedInstitution?: string | null;
};
