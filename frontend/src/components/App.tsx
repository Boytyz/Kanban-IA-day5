"use client";

import { useCallback, useEffect, useState } from "react";
import { AccountPage } from "@/components/AccountPage";
import { AppHeader } from "@/components/AppHeader";
import { AuthForm } from "@/components/AuthForm";
import { BoardsPage } from "@/components/BoardsPage";
import { ErrorScreen } from "@/components/ErrorScreen";
import { KanbanBoard } from "@/components/KanbanBoard";
import { UsersPage } from "@/components/UsersPage";
import { getProfile, logout, type Profile } from "@/lib/api";
import { navigate, useRoute } from "@/lib/route";

type Session = "loading" | "signedOut" | "error" | Profile;

export const App = () => {
  const [session, setSession] = useState<Session>("loading");
  // Incrementing this asks the server again who is signed in.
  const [reloadKey, setReloadKey] = useState(0);
  const route = useRoute();

  useEffect(() => {
    let cancelled = false;
    getProfile()
      .then((profile) => {
        if (!cancelled) setSession(profile ?? "signedOut");
      })
      .catch(() => {
        if (!cancelled) setSession("error");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const loadSession = useCallback(() => setReloadKey((key) => key + 1), []);

  const handleLogout = async () => {
    await logout();
    navigate({ page: "boards" });
    setSession("signedOut");
  };

  if (session === "error") {
    return (
      <ErrorScreen
        message="Could not reach the server."
        onRetry={() => {
          setSession("loading");
          loadSession();
        }}
      />
    );
  }
  if (session === "loading") {
    return null;
  }
  if (session === "signedOut") {
    return <AuthForm onSignedIn={loadSession} />;
  }

  return (
    <div className="min-h-screen">
      <AppHeader profile={session} page={route.page} onLogout={handleLogout} />
      {route.page === "board" ? (
        // The key gives each board its own state.
        <KanbanBoard key={route.boardId} boardId={route.boardId} profile={session} />
      ) : route.page === "account" ? (
        <AccountPage
          profile={session}
          onProfileChange={loadSession}
          onDeleted={() => setSession("signedOut")}
        />
      ) : route.page === "users" && session.role === "admin" ? (
        <UsersPage profile={session} />
      ) : (
        <BoardsPage />
      )}
    </div>
  );
};
