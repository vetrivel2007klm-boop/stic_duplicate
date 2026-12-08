"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function StudentLoginRedirect() {
  const router = useRouter();

  useEffect(() => {
    // Automatically redirect student-login to the unified login page
    router.replace("/login");
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
    </div>
  );
}
