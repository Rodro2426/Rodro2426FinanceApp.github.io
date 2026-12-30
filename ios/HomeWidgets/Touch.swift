import AppIntents
import Foundation

/// One key of the keypad.
struct PressKey: AppIntent {
    static let title: LocalizedStringResource = "Type an amount"
    static let isDiscoverable = false
    @Parameter(title: "Key") var key: String
    init() {}
    init(key: String) { self.key = key }
    func perform() async throws -> some IntentResult {
        var t = Store.typed
        let q = Store.days().first?.quick, dec = q?.dec ?? ",", group = q?.group ?? "."
        t = t.replacingOccurrences(of: group, with: "")
        if key == "del" { t = String(t.dropLast()) }
        else if key == dec { if !t.contains(dec) { t = (t.isEmpty ? "0" : t) + dec } }
        else if let i = t.firstIndex(of: Character(dec)), t.distance(from: i, to: t.endIndex) > 2 { /* Two cents at most. */ }
        else if t.count + key.count <= 11 { t = t.isEmpty && key.allSatisfy({ $0 == "0" }) ? "" : t + key }
        Store.typed = Self.grouped(t, group, dec)
        return .result()
    }
    /// 18500 -> 18.500
    static func grouped(_ t: String, _ group: String, _ dec: String) -> String {
        let p = t.split(separator: Character(dec), maxSplits: 1, omittingEmptySubsequences: false), whole = p.first.map(String.init) ?? ""
        var out = ""
        for (i, c) in whole.reversed().enumerated() { if i > 0, i % 3 == 0 { out = group + out }; out = String(c) + out }
        return p.count > 1 ? out + dec + p[1] : out
    }
}
struct PickPocket: AppIntent {
    static let title: LocalizedStringResource = "Choose the pocket"
    static let isDiscoverable = false
    @Parameter(title: "Pocket") var pocket: String
    init() {}
    init(pocket: String) { self.pocket = pocket }
    func perform() async throws -> some IntentResult { Store.into = pocket; return .result() }
}
struct SaveTyped: AppIntent {
    static let title: LocalizedStringResource = "Save the expense"
    static let isDiscoverable = false
    init() {}
    func perform() async throws -> some IntentResult {
        let s = Store.days().first, dec = s?.quick.dec ?? ","
        let n = Double(Store.typed.replacingOccurrences(of: s?.quick.group ?? ".", with: "").replacingOccurrences(of: dec, with: ".")) ?? 0
        if n > 0 { Store.leave("expense", amt: n, pocket: Store.into ?? s?.pockets.first?.id); Store.typed = "" }
        return .result()
    }
}
struct SaveOften: AppIntent {
    static let title: LocalizedStringResource = "Save a usual expense"
    static let isDiscoverable = false
    @Parameter(title: "Expense") var often: String
    init() {}
    init(often: String) { self.often = often }
    func perform() async throws -> some IntentResult { Store.leave("often", ref: often); return .result() }
}
struct MarkPaid: AppIntent {
    static let title: LocalizedStringResource = "Mark as paid"
    static let isDiscoverable = false
    @Parameter(title: "Bill") var bill: String
    init() {}
    init(bill: String) { self.bill = bill }
    func perform() async throws -> some IntentResult { Store.leave("paid", ref: bill); return .result() }
}
struct SpentNothing: AppIntent {
    static let title: LocalizedStringResource = "I spent nothing today"
    static let isDiscoverable = false
    init() {}
    func perform() async throws -> some IntentResult {
        // Two quick touches mark one day.
        if !Store.waiting().contains(where: { $0.kind == "zero" && Calendar.current.isDateInToday(Date(timeIntervalSince1970: $0.ts / 1000)) }) { Store.leave("zero") }
        return .result()
    }
}
