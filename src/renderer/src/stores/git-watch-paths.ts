/** A visible turn can span repositories other than the one selected in the Git pane. */
export function gitWatchPaths(sync: (paths: string[]) => void) {
  let panes: readonly string[] = []
  const cards = new Map<string, number>()
  const refresh = (): void => sync([...new Set([...panes, ...cards.keys()])])

  return {
    showProjects(paths: readonly string[]): void {
      panes = paths
      refresh()
    },
    watchTurnRepositories(paths: readonly string[]): () => void {
      for (const path of paths) cards.set(path, (cards.get(path) ?? 0) + 1)
      refresh()
      return () => {
        for (const path of paths) {
          const count = cards.get(path) ?? 0
          if (count > 1) cards.set(path, count - 1)
          else cards.delete(path)
        }
        refresh()
      }
    },
  }
}
