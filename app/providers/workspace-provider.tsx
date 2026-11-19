
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  service_type: string | null;
  status: "active" | "inactive";
  is_internal: boolean;
};

type WorkspaceContextType = {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  setActiveWorkspace: (id: string) => void;
  loading: boolean;
  error: string | null;
};

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(
  undefined
);

const STORAGE_KEY = "acm-active-workspace";

export function WorkspaceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspaceState] =
    useState<Workspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchWorkspaces() {
      setLoading(true);
      setError(null);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        setError("Sesi pengguna tidak ditemukan.");
        setLoading(false);
        return;
      }

      const { data, error: workspaceError } = await supabase
        .from("workspaces")
        .select(
          "id, name, slug, description, service_type, status, is_internal"
        )
        .order("is_internal", { ascending: false })
        .order("name", { ascending: true });

      if (workspaceError) {
        setError(workspaceError.message);
        setLoading(false);
        return;
      }

      const availableWorkspaces = (data ?? []) as Workspace[];

      setWorkspaces(availableWorkspaces);

      const savedId = localStorage.getItem(STORAGE_KEY);

      const selectedWorkspace =
        availableWorkspaces.find((workspace) => workspace.id === savedId) ??
        availableWorkspaces.find((workspace) => workspace.is_internal) ??
        availableWorkspaces[0] ??
        null;

      setActiveWorkspaceState(selectedWorkspace);

      if (selectedWorkspace) {
        localStorage.setItem(STORAGE_KEY, selectedWorkspace.id);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }

      setLoading(false);
    }

    fetchWorkspaces();
  }, [supabase]);

  const setActiveWorkspace = useCallback(
    (id: string) => {
      const selectedWorkspace = workspaces.find(
        (workspace) => workspace.id === id
      );

      if (!selectedWorkspace) return;

      setActiveWorkspaceState(selectedWorkspace);
      localStorage.setItem(STORAGE_KEY, selectedWorkspace.id);
    },
    [workspaces]
  );

  const value = useMemo(
    () => ({
      workspaces,
      activeWorkspace,
      setActiveWorkspace,
      loading,
      error,
    }),
    [workspaces, activeWorkspace, setActiveWorkspace, loading, error]
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);

  if (!context) {
    throw new Error(
      "useWorkspace must be used inside WorkspaceProvider."
    );
  }

  return context;
}
