<template>
  <Dialog
    v-model="dialogVisible"
    :before-close="beforeClose"
    :title="`移动${contentKind === 'folder' ? '文件夹' : '文档'}`"
    width="560px"
  >
    <el-form v-loading="loading" label-width="100px" @submit.prevent="submitForm">
      <el-form-item label="当前内容">
        <span>{{ contentTitle || '—' }}</span>
      </el-form-item>
      <el-form-item label="移动范围">仅限当前知识库（编号 {{ libraryId }}）</el-form-item>
      <el-form-item label="目标位置">
        <el-tree-select
          v-model="targetKey"
          class="!w-100%"
          check-strictly
          :data="targets?.options ?? []"
          default-expand-all
          :disabled="!ready || saving"
          node-key="value"
          placeholder="请选择目标位置"
          :props="{ label: 'label', children: 'children', disabled: 'disabled' }"
        />
      </el-form-item>
      <el-alert v-if="error" :closable="false" :title="error" type="error" />
      <el-alert
        v-else-if="ready && !targets?.allowed.size"
        :closable="false"
        title="当前知识库没有可移动到的位置"
        type="info"
      />
    </el-form>
    <template #footer>
      <el-button :disabled="!canSubmit" :loading="saving" type="primary" @click="submitForm"
        >移动</el-button
      >
      <el-button :disabled="saving" @click="dialogVisible = false">取消</el-button>
    </template>
  </Dialog>
</template>

<script lang="ts" setup>
import * as KnowledgeDocumentApi from '@/api/pms/kb/content/document'
import * as KnowledgeFolderApi from '@/api/pms/kb/content/folder'
import { isPositiveId, parseId } from '@/utils/id'
import { checkPermi } from '@/utils/permission'
import { PmsKnowledgeRootId } from '../utils/constants'
import { canManageKnowledgeContent } from '../utils/permission'
import { buildMoveTargets, type MoveKind, type MoveSource } from './moveTargets'

defineOptions({ name: 'PmsKnowledgeContentMoveDialog' })
const props = defineProps<{ libraryId: number }>()
const emit = defineEmits<{ success: [] }>()
const message = useMessage()
const dialogVisible = ref(false)
const contentKind = ref<MoveKind>('document')
const contentTitle = ref('')
const targetKey = ref('')
const error = ref('')
const loading = ref(false)
const saving = ref(false)
const source = shallowRef<MoveSource>()
const targets = shallowRef<ReturnType<typeof buildMoveTargets>>()
let generation = 0

const ready = computed(
  () =>
    dialogVisible.value &&
    !!source.value &&
    source.value.libraryId === props.libraryId &&
    !!targets.value &&
    checkPermi(['pms:kb:library:update'])
)
const canSubmit = computed(
  () => ready.value && !saving.value && !!targets.value?.allowed.has(targetKey.value)
)

function invalidate() {
  generation++
  targets.value = undefined
  source.value = undefined
  targetKey.value = ''
  contentTitle.value = ''
  loading.value = false
  saving.value = false
  error.value = ''
}
watch(
  dialogVisible,
  (visible) => {
    if (!visible) invalidate()
  },
  { flush: 'sync' }
)
onBeforeUnmount(invalidate)
onDeactivated(() => {
  dialogVisible.value = false
})

function beforeClose(done: () => void) {
  if (!saving.value) done()
}

/** Both entry points must verify the source and its library before asking for destinations. */
async function open(kind: MoveKind, id: number) {
  if (saving.value) return
  invalidate()
  const ticket = generation
  const libraryId = props.libraryId
  const current = () =>
    ticket === generation && dialogVisible.value && libraryId === props.libraryId
  contentKind.value = kind
  dialogVisible.value = true
  loading.value = true
  try {
    if (!isPositiveId(id) || !isPositiveId(libraryId) || !checkPermi(['pms:kb:library:update'])) {
      error.value = '无法确认当前内容或移动权限'
      return
    }
    const detail =
      kind === 'folder'
        ? await KnowledgeFolderApi.getKnowledgeFolder(id)
        : await KnowledgeDocumentApi.getKnowledgeDocument(id)
    if (!current()) return
    const sourceLibraryId = parseId(detail.libraryId)
    const sourceId = parseId(detail.id)
    const parentId = parseId(detail.parentId)
    const folderId =
      kind === 'folder'
        ? PmsKnowledgeRootId
        : 'folderId' in detail
          ? parseId(detail.folderId)
          : undefined
    if (
      sourceId === undefined ||
      sourceId !== parseId(id) ||
      sourceLibraryId !== libraryId ||
      parentId === undefined ||
      folderId === undefined ||
      (folderId !== PmsKnowledgeRootId && parentId !== PmsKnowledgeRootId) ||
      !canManageKnowledgeContent(detail.currentUserLevel)
    ) {
      error.value = '当前内容不在本库、位置不明或没有移动权限'
      return
    }
    const snapshot = { kind, id: sourceId, libraryId: sourceLibraryId, parentId, folderId }
    const tree = await KnowledgeFolderApi.getKnowledgeTree(snapshot.libraryId)
    if (!current()) return
    const nextTargets = buildMoveTargets(tree, snapshot)
    source.value = snapshot
    contentTitle.value = detail.title
    targets.value = nextTargets
  } catch {
    if (current()) error.value = '无法确认当前内容和目标目录。请刷新页面后重新打开。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
defineExpose({ open })

async function submitForm() {
  const snapshot = source.value
  const key = targetKey.value
  if (!canSubmit.value || !snapshot) return
  const ticket = generation
  let submitted = false
  saving.value = true
  try {
    // 选择后目录或权限可能变化；重新检查仍在同一库且可移动，再发出唯一的写请求。
    const tree = await KnowledgeFolderApi.getKnowledgeTree(snapshot.libraryId)
    if (ticket !== generation) return
    const target = buildMoveTargets(tree, snapshot).allowed.get(key)
    if (!ready.value || !target || key !== targetKey.value) throw new Error('目标位置已失效')
    const data = {
      id: snapshot.id,
      targetLibraryId: snapshot.libraryId,
      targetParentId: target.targetParentId
    }
    submitted = true
    const receipt =
      snapshot.kind === 'folder'
        ? await KnowledgeFolderApi.moveKnowledgeFolder(data)
        : await KnowledgeDocumentApi.moveKnowledgeDocument({
            ...data,
            targetFolderId: target.targetFolderId
          })
    if (ticket !== generation) return
    if (receipt !== true) throw new Error('未确认移动结果')
    message.success('移动成功')
    dialogVisible.value = false
    emit('success')
  } catch {
    if (ticket !== generation) return
    targets.value = undefined
    targetKey.value = ''
    error.value = submitted
      ? '未确认移动成功。请关闭弹窗并刷新目录，核对位置后再操作。'
      : '无法确认当前位置或移动权限，未提交移动。请重新打开弹窗。'
  } finally {
    if (ticket === generation) saving.value = false
  }
}
</script>
