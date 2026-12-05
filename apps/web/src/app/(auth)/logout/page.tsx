import { Suspense } from "react";
import { Metadata } from "next";
import { constructMetadata } from "@/config/site";
import { LogoutContent } from "@/features/auth/components/LogoutContent";
import { AuthLayout } from "@/shared/layouts/AuthLayout";

export const metadata: Metadata = constructMetadata({
  title: "Sign out",
  description: "Sign out of ZenAuth.",
});

export default function Page() {
  return (
    <AuthLayout>
      <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
        <LogoutContent />
      </Suspense>
    </AuthLayout>
  );
}
