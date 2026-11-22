import WorkspaceShell, { type WorkspaceSection } from "./WorkspaceShell";

export default function WorkspaceLoading({
  section,
  error,
}: {
  section: WorkspaceSection;
  error?: string;
}) {
  return (
    <WorkspaceShell section={section}>
      <main className="workspaceLoading" aria-busy={!error}>
        <div role={error ? "alert" : "status"}>
          <h1 id="main-content" tabIndex={-1}>
            {error ? "Your workspace could not be opened" : "Opening your workspace"}
          </h1>
          <p>{error || "Loading your account and saved records…"}</p>
          {error && <button type="button" onClick={() => window.location.reload()}>Try again</button>}
        </div>
        {!error && <div className="workspaceLoadingCards" aria-hidden="true"><span/><span/><span/></div>}
      </main>
    </WorkspaceShell>
  );
}
