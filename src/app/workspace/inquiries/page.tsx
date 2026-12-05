import type { Metadata } from "next";
import { InquiriesPage } from "@/features/crm/inquiries-page";

export const metadata: Metadata = { title: "Inquiries", robots: { index: false, follow: false } };

export default function Page() {
  return <InquiriesPage />;
}
