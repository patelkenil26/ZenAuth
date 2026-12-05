import { Suspense } from "react";
import { Metadata } from "next";
import { constructMetadata } from "@/config/site";
import { InviteContent } from "@/features/auth/components/InviteContent";
import { AuthLayout } from "@/shared/layouts/AuthLayout";

export const metadata: Metadata = constructMetadata({
  title: "Invitation",
  description: "Accept an invitation to a team.",
});

export default function Page() {
  return (
    <AuthLayout>
      <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
        <InviteContent />
      </Suspense>
    </AuthLayout>
  );
}
