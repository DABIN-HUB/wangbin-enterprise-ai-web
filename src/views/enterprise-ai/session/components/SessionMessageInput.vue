<template>
  <form class="composer" @submit.prevent="submit">
    <label for="enterprise-ai-question">输入问题</label>
    <textarea
      id="enterprise-ai-question"
      v-model="text"
      rows="4"
      maxlength="16000"
      :disabled="disabled"
      placeholder="请输入问题，继续当前会话"
      @keydown="keydown"
    ></textarea>
    <slot></slot>
    <div class="composer-footer">
      <span class="composer-note">Enter 发送，Shift + Enter 换行 · {{ text.length }}/16000</span>
      <el-button type="primary" native-type="submit" :disabled="!allowed">发送</el-button>
    </div>
  </form>
</template>
<script setup lang="ts">
const props = defineProps<{ disabled: boolean; canSend: boolean }>()
const text = defineModel<string>({ required: true })
const emit = defineEmits<{ send: [] }>()
const allowed = computed(
  () => !props.disabled && props.canSend && !!text.value.trim() && text.value.length <= 16000
)
const submit = () => {
  if (allowed.value) emit('send')
}
const keydown = (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  if (!event.repeat) submit()
}
</script>
<style scoped>
.composer {
  display: grid;
  gap: 10px;
  margin-top: 16px;
}

.composer label {
  font-weight: 600;
}

.composer textarea {
  width: 100%;
  min-height: 96px;
  padding: 10px;
  font: inherit;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  box-sizing: border-box;
  resize: vertical;
}

.composer textarea:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.composer-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.composer-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
