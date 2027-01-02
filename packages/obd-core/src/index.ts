export { parseHexBytes } from './decoder/hex';
export {
  EXPANDED_PID_IDS,
  EXPANDED_PID_SPECS,
  expandedSupport,
  decodeExpandedPid,
  type ExpandedPidId,
  type ExpandedSupport,
  type PidSupportEvidence,
} from './diagnostic/expandedCatalog';
export type { ExpandedOutcome } from './diagnostic/expandedRead';
export type { ExpandedPilotReadiness, ExpandedPilotStatus } from './diagnostic/expandedPilot';
export { decodeCoolantTemperature, decodeEngineRpm } from './decoder/pids';
export {
  decodeDtcBytes,
  decodeDtcs,
  decodeMonitorStatus,
  decodePid,
  decodeReadiness,
  decodeSupportedPids,
  mergeDtcs,
  parseAdapterVoltage,
  PID_SPECS,
} from './decoder/obd';
export {
  familyFromDescription,
  parseFrames,
  type EcuMessage,
  type ProtocolFamily,
} from './decoder/frames';
export {
  assessDiagnostic,
  FAULT_QUERIES,
  isConcluded,
  type AssessmentInput,
} from './diagnostic/assessment';
export {
  CHARGING_VOLTS,
  CLEAR_TIMEOUT_MS,
  type ClearOutcome,
  type SafetyRefusal,
} from './diagnostic/clear';
export { type FreezeFrameOutcome } from './diagnostic/freezeFrame';
export {
  decodeKwpCodes,
  decodeUdsCodes,
  type ModuleClearOutcome,
  type ModuleCode,
  type ModuleProtocol,
  type ModuleReadOutcome,
} from './diagnostic/moduleCodes';
export {
  TRIP_READINGS,
  type TripReading,
  type TripSample,
  type TripSampleOutcome,
} from './diagnostic/trip';
export {
  readWatchRound,
  WATCH_ROTATION,
  type MilStatus,
  type WatchOutcome,
  type WatchSlot,
} from './diagnostic/watch';
export { MONITOR_TEST_MIDS, type MonitorTestsOutcome } from './diagnostic/monitorTests';
export {
  decodeMonitorTests,
  FREEZE_FRAME_PIDS,
  type FreezeFramePid,
  type MonitorTestResult,
  type TestUnit,
} from './decoder/mode0206';
export {
  PROBE_MODULES,
  type KLineModuleResult,
  type KLineProbeOutcome,
  KLINE_MODULES,
  type ProbeModuleId,
  type ProbeModuleResult,
  type ProbeOutcome,
  type ProbeReply,
} from './diagnostic/probe';
export {
  DIAGNOSTIC_PLAN,
  RULES_VERSION,
  runDiagnostic,
  type EngineOutcome,
} from './diagnostic/engine';
export { cleanFrame, ResponseFramer } from './elm327/framer';
export { DEFAULT_TIMEOUTS, Elm327Protocol, type ProtocolTimeouts } from './elm327/protocol';
export { CommandQueue, type QueueResult } from './elm327/queue';
export { classifyReply, type AdapterReply } from './elm327/response';
export {
  ADAPTER_COMMANDS,
  CommandPolicy,
  ECU_REQUESTS,
  ForbiddenCommandError,
  PROBE_COMMANDS,
  SERVICE_REQUESTS,
  type ServiceRequestId,
  type AdapterCommandId,
  type AllowedCommand,
  type AllowedText,
} from './policy/commands';
export {
  ALL_LIVE_READINGS,
  LIVE_EXTRA_READINGS,
  LIVE_MAX_SPEED_KMH,
  LIVE_READINGS,
  LIVE_SLOW_READINGS,
  readLiveSnapshot,
  type LiveOutcome,
  type LiveBaseRequest,
  type LiveExtraRequest,
  type LiveRoundPlan,
  type LiveRequest,
  type LiveSnapshot,
} from './diagnostic/live';
export { LINK_TIMEOUT_MS, ObdSession, type VoltageOutcome } from './session/ObdSession';
export {
  ConversationRecorder,
  MAX_RX_CHARS_PER_STEP,
  MAX_TRACE_STEPS,
  summarizeTrace,
  type Trace,
  type TraceStep,
  type TraceSummary,
} from './transport/recorder';
export {
  CancelToken,
  errorCodeOf,
  TransportError,
  type Cancel,
  type Clock,
  type Transport,
  type TransportState,
  type Unsubscribe,
} from './transport/types';
export type * from './model/types';
