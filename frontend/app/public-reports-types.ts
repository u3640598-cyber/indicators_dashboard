import type { ReportSide } from "./insights/tagging.ts";
import type { DataTagPair } from "./reports/reports-types.ts";

export type AutoPublicReport = {
  id: string;
  institution: string;
  title: string;
  publishedDate: string;
  pages: number | null;
  reportType: string;
  fileName: string | null;
  publicPdf: string | null;
  sourceUrl: string;
  side: ReportSide;
  department: string;
  text: string;
  dataTags?: DataTagPair[];
  source?: string;
  sha256?: string;
};

export type PublicReportsBundle = {
  meta: {
    agentLabel: string;
    description: string;
    count: number;
    updatedAt: string;
  };
  reports: AutoPublicReport[];
};
