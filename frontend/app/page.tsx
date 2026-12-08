"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { api } from "@/lib/api";

export default function Home() {
  const router = useRouter();
  const { dispatch } = useApp();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      const isValid = await api.verifyToken();
      if (isValid) {
        dispatch({ type: "LOGIN" });
        router.replace("/attendance");
      } else {
        localStorage.removeItem("token");
        router.replace("/login");
      }
      setChecking(false);
    };
    checkAuth();
  }, [router, dispatch]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return null;
}
