import Foundation
import JavaScriptCore
import Observation

/// What the screens show. The numbers and the words come ready from `app/src/native/brain.ts`.
struct Snapshot: Decodable, Equatable {
    struct Face: Decodable, Equatable, Identifiable { let id, title, amount, sub: String; let part: Double; let over: Bool }
    struct Pocket: Decodable, Equatable, Identifiable { let id, name, icon, letter, left, sub, spent, bg, ink: String; let part: Double; let over: Bool }
    struct Bill: Decodable, Equatable, Identifiable { let id, name, when, amount, bg, ink: String; let income, paid, late: Bool; let day: Int }
    struct BillGroup: Decodable, Equatable, Identifiable { let id, title, total: String; let rows: [Bill] }
    struct Movement: Decodable, Equatable, Identifiable { let id, title, sub, amount: String; let income: Bool }
    struct Day: Decodable, Equatable, Identifiable { let id, title: String; let rows: [Movement] }
    struct Account: Decodable, Equatable, Identifiable { let id, name, kind, amount, bg, ink: String; let card: Bool; let part: Double? }
    struct AccountGroup: Decodable, Equatable, Identifiable { let id, title, total: String; let rows: [Account] }
    struct Goal: Decodable, Equatable, Identifiable { let id, name, saved, target, bg, ink: String; let part: Double }

    let name, date, month, symbol: String
    let decimals: Int
    let safe: [Face]
    let worth, have, owe, spent, toPay, income, plan, free: String
    let planPart: Double
    let freeUnder: Bool
    let pockets: [Pocket]
    let coming: [Bill]
    let fixed: [BillGroup]
    let recent: [Day]
    let accounts: [AccountGroup]
    let goals: [Goal]
}

struct BrainError: LocalizedError { let text: String; var errorDescription: String? { text } }

/// Runs the money logic shared with the web app, inside the phone and with no connection.
@MainActor
final class Brain {
    private let context = JSContext()!
    private var words: [String: String] = [:]

    init() {
        let spanish = Locale.preferredLanguages.first?.hasPrefix("es") ?? false
        // The logic expects a browser: it reads the language from localStorage and sets a timer to save. Swift saves instead.
        context.evaluateScript("var localStorage={getItem:k=>k==='pockets-lang'?'\(spanish ? "es" : "en")':null,setItem(){},removeItem(){}};var setTimeout=()=>0,clearTimeout=()=>{};")
        guard let url = Bundle.main.url(forResource: "brain", withExtension: "jsbundle"), let code = try? String(contentsOf: url, encoding: .utf8) else { fatalError("brain.jsbundle is missing: run `npm run native` in app/") }
        context.evaluateScript(code)
    }

    func call(_ name: String, _ arguments: Any...) throws -> String {
        context.exception = nil
        let result = context.objectForKeyedSubscript("POCKETS")?.invokeMethod(name, withArguments: arguments)
        if let error = context.exception {
            context.exception = nil
            throw BrainError(text: error.objectForKeyedSubscript("message")?.toString() ?? error.toString())
        }
        guard let result, result.isString else { throw BrainError(text: "\(name) gave no answer") }
        return result.toString()
    }

    func word(_ english: String) -> String {
        if let known = words[english] { return known }
        let translated = (try? call("words", english)) ?? english
        words[english] = translated
        return translated
    }
}

@MainActor @Observable
final class Store {
    private(set) var view: Snapshot
    /// Something the person has to know, shown in an alert.
    var problem: String?
    @ObservationIgnored let brain = Brain()
    @ObservationIgnored private let file = URL.applicationSupportDirectory.appending(path: "pockets.json")
    /// The saved file is there but couldn't be opened: it is never written over.
    @ObservationIgnored private var locked = false

    init() {
        do {
            let saved = FileManager.default.fileExists(atPath: file.path) ? try String(contentsOf: file, encoding: .utf8) : ""
            view = try Self.read(brain.call("start", saved))
        } catch {
            locked = true
            guard let sample = try? Self.read(brain.call("start", "")) else { fatalError("The money logic doesn't start: \(error)") }
            view = sample
            problem = brain.word("Your saved data couldn't be opened. It is still on this phone and nothing will be written over it.")
        }
    }

    private static func read(_ json: String) throws -> Snapshot { try JSONDecoder().decode(Snapshot.self, from: Data(json.utf8)) }

    /// Runs one change, shows it and saves it.
    @discardableResult
    private func change(_ name: String, _ arguments: Any...) -> Bool {
        do {
            let json = switch arguments.count {
            case 0: try brain.call(name)
            case 1: try brain.call(name, arguments[0])
            default: try brain.call(name, arguments[0], arguments[1], arguments[2], arguments[3])
            }
            view = try Self.read(json)
            try save()
            return true
        } catch {
            problem = error.localizedDescription
            return false
        }
    }

    private func save() throws {
        guard !locked else { return }
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        // Encrypted by the iPhone while it is locked.
        try Data(brain.call("save").utf8).write(to: file, options: [.atomic, .completeFileProtection])
    }

    /// A new day may have started while the app was in the background.
    func reload() { if !locked, let now = try? brain.call("save") { change("start", now) } }

    func addExpense(_ amount: Double, pocket: String, account: String, note: String) -> Bool { change("addExpense", amount, pocket, account, note) }
    func deleteExpense(_ id: String) { change("deleteExpense", id) }
    func markPaid(_ id: String) { change("markPaid", id) }
    func restore(_ url: URL) {
        let open = url.startAccessingSecurityScopedResource()
        defer { if open { url.stopAccessingSecurityScopedResource() } }
        do { let text = try String(contentsOf: url, encoding: .utf8); locked = false; change("restore", text) } catch { problem = error.localizedDescription }
    }

    /// The Spanish line of a text (from the web app's own dictionary), or the English one.
    func t(_ english: String) -> String { brain.word(english) }
}
