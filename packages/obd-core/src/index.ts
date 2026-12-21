export { parseHexBytes } from './decoder/hex';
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
export { CLEAR_TIMEOUT_MS, type ClearOutcome } from './diagnostic/clear';
export { type FreezeFrameOutcome } from './diagnostic/freezeFrame';
export {
  TRIP_READINGS,
  type TripReading,
  type TripSample,
  type TripSampleOutcome,
} from './diagnostic/trip';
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
export {
  CommandQueue,
  type QueueResult,
  type QueuePriority,
  type QueueFault,
} from './elm327/queue';
export {
  COMPATIBILITY_REGISTRY,
  resolveCompatibility,
  safetySessionStatus,
  type CompatibilityRecord,
  type CompatibilityStatus,
  type HardwareIdentity,
  type VehicleScope,
  type SafetySessionStatus,
} from './policy/compatibility';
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
  LIVE_SPEED_RECHECK_EVERY,
  readLiveSnapshot,
  type LiveOutcome,
  type LiveBaseRequest,
  type LiveExtraRequest,
  type LiveRoundPlan,
  type LiveRequest,
  type LiveSnapshot,
} from './diagnostic/live';
export { ObdSession, type VoltageOutcome } from './session/ObdSession';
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
  assertPhysicalObdAllowed,
  ExperimentalReadAccess,
  canReadTransport,
  isOfflineOrigin,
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
