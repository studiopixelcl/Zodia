"use client";
import { SessionProvider } from "next-auth/react";
import { ToastProvider } from "./ui/ToastProvider";

export default function AuthProvider({ children }) {
  return (
    <SessionProvider basePath="/zodia/api/auth">
      <ToastProvider>{children}</ToastProvider>
    </SessionProvider>
  );
}