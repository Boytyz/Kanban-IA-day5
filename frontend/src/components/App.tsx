"use client";

import { useEffect, useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { LoginForm } from "@/components/LoginForm";
import { getUsername, logout } from "@/lib/api";

type Session = "loading" | "signedOut" | "signedIn";

export const App = () => {
  const [session, setSession] = useState<Session>("loading");

  useEffect(() => {
    getUsername().then((username) =>
      setSession(username ? "signedIn" : "signedOut")
    );
  }, []);

  const handleLogout = async () => {
    await logout();
    setSession("signedOut");
  };

  if (session === "loading") {
    return null;
  }
  if (session === "signedOut") {
    return <LoginForm onLogin={() => setSession("signedIn")} />;
  }
  return <KanbanBoard onLogout={handleLogout} />;
};
