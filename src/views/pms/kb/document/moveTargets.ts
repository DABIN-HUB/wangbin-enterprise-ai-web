import type { PmsKnowledgeDocumentTreeNode } from '@/api/pms/kb/content/document'
import type { PmsKnowledgeFolderTreeNode, PmsKnowledgeTreeVO } from '@/api/pms/kb/content/folder'
import { parseId } from '@/utils/id'
import { PmsKnowledgeRootId } from '../utils/constants'
import { canManageKnowledgeContent } from '../utils/permission'

export type MoveKind = 'folder' | 'document'

export interface MoveSource {
  kind: MoveKind
  id: number
  libraryId: number
  parentId: number
  folderId: number
}

interface TargetOption {
  value: string
  label: string
  disabled: boolean
  children: TargetOption[]
}

/** Both the selector and submit use this one projection of the source library's current tree. */
export function buildMoveTargets(tree: PmsKnowledgeTreeVO, source: MoveSource) {
  if (parseId(tree.libraryId) !== source.libraryId) throw new Error('知识库已变更')
  const sourceKey = `${source.kind}-${source.id}`
  const currentKey =
    source.parentId !== PmsKnowledgeRootId
      ? `${source.kind}-${source.parentId}`
      : source.folderId !== PmsKnowledgeRootId
        ? `folder-${source.folderId}`
        : 'root'
  const allowed = new Map<string, { targetFolderId: number; targetParentId: number }>()
  const seen = new Set<string>()
  let sourceConfirmed = false

  function option(
    kind: MoveKind | 'root',
    id: number,
    label: string,
    eligible: boolean
  ): TargetOption {
    const value = kind === 'root' ? 'root' : `${kind}-${id}`
    if (seen.has(value)) throw new Error('目录编号无效')
    seen.add(value)
    const disabled = !eligible || value === currentKey
    if (!disabled) {
      // A document parent is the sole container, even when displayed inside a folder.
      allowed.set(value, {
        targetFolderId: source.kind === 'document' && kind === 'folder' ? id : PmsKnowledgeRootId,
        targetParentId: source.kind === 'folder' || kind === 'document' ? id : PmsKnowledgeRootId
      })
    }
    return { value, label, disabled, children: [] }
  }

  function append(
    kind: MoveKind,
    node: PmsKnowledgeFolderTreeNode | PmsKnowledgeDocumentTreeNode,
    parent: TargetOption,
    insideSource: boolean
  ) {
    const id = parseId(node.id)
    if (id === undefined || id === PmsKnowledgeRootId) throw new Error('目录编号无效')
    const isSource = `${kind}-${id}` === sourceKey
    const manageable = canManageKnowledgeContent(node.currentUserLevel)
    if (isSource) sourceConfirmed = manageable && parent.value === currentKey
    const blockedBranch = insideSource || isSource
    const item = option(kind, id, node.title, manageable && !blockedBranch)
    parent.children.push(item)
    return { item, id, blockedBranch }
  }

  // A permission-filtered response can promote an orphan. Never offer that detached branch.
  function addDocuments(
    nodes: PmsKnowledgeDocumentTreeNode[],
    parent: TargetOption,
    parentId: number,
    insideSource: boolean
  ) {
    for (const node of nodes) {
      if (parseId(node.parentId) !== parentId) continue
      const { item, id, blockedBranch } = append('document', node, parent, insideSource)
      addDocuments(node.children, item, id, blockedBranch)
    }
  }

  function addFolders(
    nodes: PmsKnowledgeFolderTreeNode[],
    parent: TargetOption,
    parentId: number,
    insideSource: boolean
  ) {
    for (const node of nodes) {
      if (parseId(node.parentId) !== parentId) continue
      const { item, id, blockedBranch } = append('folder', node, parent, insideSource)
      addFolders(node.children, item, id, blockedBranch)
      if (source.kind === 'document')
        addDocuments(node.documents, item, PmsKnowledgeRootId, blockedBranch)
    }
  }

  const root = option('root', PmsKnowledgeRootId, '知识库根目录', tree.manageStatus === true)
  addFolders(tree.folders, root, PmsKnowledgeRootId, false)
  if (source.kind === 'document') addDocuments(tree.documents, root, PmsKnowledgeRootId, false)
  if (!sourceConfirmed) throw new Error('无法确认当前内容的位置或管理权限')
  return { options: [root], allowed }
}
