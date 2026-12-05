import { Metadata } from "next";
import { constructMetadata, pageMetadata } from "@/config/site";
import { AppManageContent } from "@/features/developer/manage/AppManageContent";

export const metadata: Metadata = constructMetadata(pageMetadata.developer);

export default async function ManageAppPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  return <AppManageContent clientId={clientId} />;
}
