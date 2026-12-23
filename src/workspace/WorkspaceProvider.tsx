import { createContext, use, useCallback, useMemo, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/i18n';
import { useGame, type Game } from './game';
import { emptyWorkspace, workspaceSchema, type Workspace } from './workspace';

const KEY = 'sptool.workspace';

function read(): Workspace | null {
  try {
    return workspaceSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null')).data ?? null;
  } catch {
    return null;
  }
}

type Value = {
  game: Game;
  workspace: Workspace;
  /** แก้แล้วเก็บลงเบราว์เซอร์ทันที */
  update: (change: (workspace: Workspace) => Workspace) => void;
};
const WorkspaceContext = createContext<Value | null>(null);

/** งานของผู้ใช้อยู่ในเบราว์เซอร์ PS เกี่ยวข้องเฉพาะตอน Sync */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const game = useGame();
  const [saved, setSaved] = useState(read);
  const ids = game.characterIds.join();
  const initial = useMemo(() => emptyWorkspace(ids.split(',').map(Number)), [ids]);
  const workspace = saved ?? initial;

  const update = useCallback<Value['update']>(
    (change) =>
      setSaved((previous) => {
        const next = change(previous ?? initial);
        localStorage.setItem(KEY, JSON.stringify(next));
        return next;
      }),
    [initial],
  );

  if (!game.ready) return <p role="status" className="notice page">{t('loading')}</p>;
  return <WorkspaceContext value={{ game, workspace, update }}>{children}</WorkspaceContext>;
}

export function useWorkspace() {
  const value = use(WorkspaceContext);
  if (!value) throw new Error('WorkspaceProvider is missing');
  return value;
}
