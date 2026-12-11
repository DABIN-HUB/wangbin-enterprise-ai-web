import type { RetrievalConfig, RetrievalConfigOverride } from '@/api/enterprise-ai/common/types'
import type {
  AiKnowledgeParserConfig,
  AiKnowledgeParserOptions
} from '@/api/enterprise-ai/knowledge'

export type RetrievalDraft = Partial<RetrievalConfig>
export const GENERAL_COMPONENT = 'GeneralChunker:SixApplesFall' as const
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const ratio = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const onlyKeys = (value: Record<string, unknown>, keys: string[]) =>
  Object.keys(value).every((key) => keys.includes(key))
const text = (value: unknown, max: number, allowEmpty = false): value is string =>
  typeof value === 'string' && (allowEmpty || value.length > 0) && value.length <= max
const hasControl = (value: string) =>
  Array.from(value).some((char) => {
    const code = char.charCodeAt(0)
    return code < 32 || (code >= 127 && code <= 159)
  })

export const validEmbedding = (value: string) =>
  value.length <= 255 && /^[^@\s]+@[^@\s]+$/.test(value) && !hasControl(value)

export const validRetrieval = (
  value: RetrievalDraft | undefined,
  options: AiKnowledgeParserOptions
): value is RetrievalConfig => {
  const limits = options.limits
  return (
    record(value) &&
    onlyKeys(value, [
      'topK',
      'similarityThreshold',
      'keywordWeight',
      'candidateCount',
      'maxEvidenceChars',
      'rerankModel'
    ]) &&
    integer(value.topK, limits.topKMin, limits.topKMax) &&
    integer(value.candidateCount, value.topK, limits.candidateCountMax) &&
    integer(value.maxEvidenceChars, 1, limits.maxEvidenceCharsMax) &&
    ratio(value.similarityThreshold) &&
    ratio(value.keywordWeight) &&
    (value.rerankModel == null ||
      (text(value.rerankModel, limits.rerankModelMaxLength) &&
        value.rerankModel === value.rerankModel.trim() &&
        !hasControl(value.rerankModel)))
  )
}

export const validParserOptions = (options: AiKnowledgeParserOptions) => {
  const general = options?.parserFields?.general
  const limits = options?.limits
  return (
    !!general &&
    !!limits &&
    typeof options.apiVersion === 'string' &&
    !!options.apiVersion &&
    options.embeddingFormat === 'model@factory' &&
    options.rerankMode === 'CONFIGURED_ID' &&
    Array.isArray(options.supportedParsers) &&
    options.supportedParsers.length > 0 &&
    options.supportedParsers.every((parser) => typeof parser === 'string' && !!parser) &&
    general.componentKey === GENERAL_COMPONENT &&
    integer(general.chunkTokenSize?.min, 1, 8192) &&
    integer(general.chunkTokenSize?.max, general.chunkTokenSize.min, 8192) &&
    integer(general.delimiters?.maxItems, 1, 32) &&
    integer(general.delimiters?.maxLength, 1, 128) &&
    typeof general.parentChild?.supported === 'boolean' &&
    integer(general.parentChild?.maxDelimiterLength, 1, 128) &&
    integer(limits.topKMin, 1, 100) &&
    integer(limits.topKMax, limits.topKMin, 100) &&
    integer(limits.candidateCountMax, limits.topKMax, 4096) &&
    integer(limits.maxEvidenceCharsMax, 1, 32768) &&
    integer(limits.rerankModelMaxLength, 1, 255) &&
    validRetrieval(options.defaultRetrievalConfig, options)
  )
}

/** 严格检查已持久化形状，未知字段不得被编辑器默默丢弃。 */
export const validParserConfig = (
  parser: string,
  config: unknown,
  options: AiKnowledgeParserOptions
): config is AiKnowledgeParserConfig => {
  if (!options.supportedParsers.includes(parser) || !record(config)) return false
  if (parser !== 'general') return Object.keys(config).length === 0
  if (!onlyKeys(config, [GENERAL_COMPONENT])) return false
  if (!Object.hasOwn(config, GENERAL_COMPONENT)) return true
  const general = config[GENERAL_COMPONENT]
  if (!record(general) || !onlyKeys(general, ['chunk_token_size', 'delimiters', 'parent_child']))
    return false
  const fields = options.parserFields.general
  if (
    Object.hasOwn(general, 'chunk_token_size') &&
    !integer(general.chunk_token_size, fields.chunkTokenSize.min, fields.chunkTokenSize.max)
  )
    return false
  if (
    Object.hasOwn(general, 'delimiters') &&
    (!Array.isArray(general.delimiters) ||
      general.delimiters.length > fields.delimiters.maxItems ||
      !general.delimiters.every((item) => text(item, fields.delimiters.maxLength)))
  )
    return false
  if (!Object.hasOwn(general, 'parent_child')) return true
  const parent = general.parent_child
  return (
    fields.parentChild.supported &&
    record(parent) &&
    onlyKeys(parent, ['use_parent_child', 'children_delimiter']) &&
    typeof parent.use_parent_child === 'boolean' &&
    (parent.use_parent_child
      ? text(parent.children_delimiter, fields.parentChild.maxDelimiterLength)
      : !Object.hasOwn(parent, 'children_delimiter') ||
        text(parent.children_delimiter, fields.parentChild.maxDelimiterLength, true))
  )
}

/** 仅复制已校验配置，保留空组件、空数组、显式关闭等原有语义。 */
export const copyParserConfig = (config: AiKnowledgeParserConfig): AiKnowledgeParserConfig => {
  const general = config[GENERAL_COMPONENT]
  if (!general) return {}
  return {
    [GENERAL_COMPONENT]: {
      ...general,
      ...(general.delimiters ? { delimiters: [...general.delimiters] } : {}),
      ...(general.parent_child ? { parent_child: { ...general.parent_child } } : {})
    }
  }
}

// T10 RagflowRetrievalConfig 的共享覆盖范围；助手编辑不要求知识库管理权限。
export const RETRIEVAL_OVERRIDE_LIMITS: AiKnowledgeParserOptions['limits'] = {
  topKMin: 1,
  topKMax: 100,
  candidateCountMax: 4096,
  maxEvidenceCharsMax: 32768,
  rerankModelMaxLength: 255
}
export const validRetrievalOverride = (value: RetrievalConfigOverride | null | undefined) => {
  if (value == null) return true
  const limits = RETRIEVAL_OVERRIDE_LIMITS
  return (
    record(value) &&
    onlyKeys(value, [
      'topK',
      'similarityThreshold',
      'keywordWeight',
      'candidateCount',
      'maxEvidenceChars',
      'rerankModel'
    ]) &&
    (value.topK == null || integer(value.topK, limits.topKMin, limits.topKMax)) &&
    (value.candidateCount == null ||
      integer(value.candidateCount, value.topK ?? 1, limits.candidateCountMax)) &&
    (value.maxEvidenceChars == null ||
      integer(value.maxEvidenceChars, 1, limits.maxEvidenceCharsMax)) &&
    (value.similarityThreshold == null || ratio(value.similarityThreshold)) &&
    (value.keywordWeight == null || ratio(value.keywordWeight)) &&
    (value.rerankModel == null ||
      (text(value.rerankModel, limits.rerankModelMaxLength) &&
        value.rerankModel === value.rerankModel.trim() &&
        !hasControl(value.rerankModel)))
  )
}
