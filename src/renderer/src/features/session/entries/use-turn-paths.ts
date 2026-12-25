import { useEffect, useMemo, useState } from 'react'
import { changedFileCount, type GitStatus } from '@shared/git'
import { pendingTurnPaths } from '@shared/turn-change-actions'
import { changesRepoKey, loadChanges } from '@renderer/features/git/use-git-data'
import { watchTurnRepositories } from '@renderer/stores/git'
import type { TurnChangeRepoGroup } from './change-groups'

const CLEAN = new Map<string, string>()
type Pending = Map<string, ReadonlyMap<string, string>>
const indexes = new WeakMap<GitStatus, ReadonlyMap<string, string>>()

/** Share the Git pane's list per status revision. Never use a previous list to enable writes. */
export function useTurnPaths(
  projectPath: string,
  groups: readonly TurnChangeRepoGroup[],
  statuses: Readonly<Record<string, GitStatus | undefined>>,
): { pending: Pending; verified: boolean } {
  const repos = useMemo(
    () =>
      groups.map((group) => ({
        group,
        path: group.repoRoot && group.repoRoot in statuses ? group.repoRoot : projectPath,
      })),
    [groups, projectPath, statuses],
  )
  const paths = [...new Set(repos.map(({ path }) => path))].join('\0')
  useEffect(() => (paths ? watchTurnRepositories(paths.split('\0')) : undefined), [paths])

  const [loaded, setLoaded] = useState<Map<GitStatus, ReadonlyMap<string, string>>>(new Map())
  useEffect(() => {
    let live = true
    const dirty = new Set<GitStatus>()
    for (const { group, path } of repos) {
      const status = statuses[path]
      if (!group.gitRoot || !status?.repo || status.stale || !changedFileCount(status.changes))
        continue
      dirty.add(status)
      const key = changesRepoKey(path, status.repo.root)
      void loadChanges(path, key, status.updatedAt).then(
        (files) => {
          if (!live) return
          const pending = indexes.get(status) ?? pendingTurnPaths(path, files)
          indexes.set(status, pending)
          setLoaded((previous) => {
            const next = new Map([...previous].filter(([revision]) => dirty.has(revision)))
            next.set(status, pending)
            return next
          })
        },
        () => {
          // Unknown stays read-only until the next status refresh.
        },
      )
    }
    return () => {
      live = false
    }
  }, [repos, statuses])

  const result: Pending = new Map()
  for (const { group, path } of repos) {
    const status = statuses[path]
    if (!status?.repo || status.stale) continue
    const pending = changedFileCount(status.changes) ? loaded.get(status) : CLEAN
    if (pending) result.set(group.key, pending)
  }
  const verified = repos.every(({ path }) => statuses[path] && !statuses[path]?.stale)
  return { pending: result, verified }
}
