import Foundation

/**
 Segunda barreira da allowlist no iPhone (ADR 0004, 0026 e 0027), igual ao `CommandGuard.kt` do
 Android. Mesmo que um erro no JavaScript passe pela fila, o Bluetooth só escreve uma linha
 inteira que esteja nesta lista, terminada em CR. O teste `nativeAllowlist.test.ts` falha se
 esta lista, a do Kotlin e a de `packages/obd-core/src/policy/commands.ts` se afastarem.
 */
enum CommandGuard {
  private static let cr: UInt8 = 0x0D

  private static let allowed: Set<String> = [
    // Conversa com o adaptador
    "ATZ", "ATI", "ATE0", "ATL0", "ATS0", "ATH0", "ATH1", "ATSP0",
    "ATDP", "ATRV",
    // Leituras da central (modos 01, 03, 07 e 0A)
    "0100", "0120", "0140", "0101", "0104", "0105", "010C", "010D",
    "0111", "0142", "0121", "0131", "014E", "010B", "010F", "0110",
    "010E", "0106", "0107", "0133", "012F", "03", "07", "0A",
    // Diagnóstico expandido, só leitura com o carro parado (ADR 0104)
    "015C", "010A", "0122", "0123", "0114", "0115", "0124", "0125",
    "0134", "0135", "013C", "013D", "013E", "013F", "0152", "015B",
    "015E",
    // Foto da falha (ADR 0013)
    "020200", "020000", "020400", "020500", "020600", "020700", "020B00", "020C00",
    "020D00", "020F00", "021100",
    // Autotestes da central (ADR 0013)
    "0600", "0620", "0640", "0660", "0680", "06A0", "06C0", "06E0",
    "0601", "0602", "0603", "0604", "0605", "0606", "0607", "0608",
    "0609", "060A", "060B", "060C", "060D", "060E", "060F", "0610",
    "0621", "0622", "0623", "0624", "0631", "0632", "0633", "0634",
    "0635", "0636", "0637", "0638", "0639", "063A", "063B", "063C",
    "063D", "06A1", "06A2", "06A3", "06A4", "06A5", "06A6", "06A7",
    "06A8",
    // Apagar códigos do motor (ADR 0011)
    "04",
    // Descoberta de módulos (ADR 0012)
    "ATSH7D1", "ATCRA7D9", "ATSH7D2", "ATCRA7DA", "ATSH7E1", "ATCRA7E9", "1902FF", "1800FF00",
    "ATSH7DF", "ATCRA", "ATSP5", "ATFI", "ATSH8158F1", "ATSH8128F1", "1802FF00",
    // Apagar códigos de módulos (ADR 0018)
    "14FFFFFF", "14FF00",
  ]

  static func allows(_ bytes: [UInt8]) -> Bool {
    guard bytes.last == cr, let line = String(bytes: bytes.dropLast(), encoding: .ascii) else {
      return false
    }
    return allowed.contains(line)
  }
}
