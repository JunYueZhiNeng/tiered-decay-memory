'use strict'

const {
  TieredMemory,
  MAX_LEVEL,
  DEFAULT_HOT_MAX_AGE_MS,
  DEFAULT_DECAY_INTERVAL_MS
} = require('./TieredMemory')
const { PinPolicy } = require('./pins/PinPolicy')
const { ManualPinPolicy } = require('./pins/ManualPinPolicy')
const { KeywordPinPolicy } = require('./pins/KeywordPinPolicy')
const { normalize, tokenize } = require('./search/tokenizer')
const {
  ThreeSlotMemory,
  CompactionPolicy,
  DedupCompactionPolicy,
  tidalSplit,
  survivingFraction,
  recallEase,
  recallDecay,
  linearExtractionRate,
  THREE_SLOT_DEFAULTS
} = require('./slots/ThreeSlotMemory')

module.exports = {
  TieredMemory,
  PinPolicy,
  ManualPinPolicy,
  KeywordPinPolicy,
  normalize,
  tokenize,
  MAX_LEVEL,
  DEFAULT_HOT_MAX_AGE_MS,
  DEFAULT_DECAY_INTERVAL_MS,
  ThreeSlotMemory,
  CompactionPolicy,
  DedupCompactionPolicy,
  tidalSplit,
  survivingFraction,
  recallEase,
  recallDecay,
  linearExtractionRate,
  THREE_SLOT_DEFAULTS
}
