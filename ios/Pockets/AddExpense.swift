import AppIntents
import SwiftUI
import WebKit

/// The questions the page left written (app/src/lib/shortcut.ts), with their answers ready to pick.
nonisolated struct Ask: Decodable, Sendable {
    struct Choice: Decodable, Sendable {
        let id, name: String
        let sub, of: String?
        let next: [Step]?
        let skip: [String]?
    }
    struct Step: Decodable, Sendable {
        let id, kind, ask: String
        let again, done: String?
        let options: [Choice]?
    }
    /// What Wallet's automation needs (AddPurchase.swift).
    struct Pay: Decodable, Sendable {
        let home: String
        let steps: [Step]
        let stores: [Choice]
        let acct: Step?
        let cards, names: [String]
        let test, foreign: String
    }
    /// How your currency writes a number: "16.000", "12,5".
    struct Pad: Decodable, Sendable {
        let symbol, group, dec: String
        let cents: Bool
        func text(_ value: Double) -> String {
            let number = value.formatted(.number.precision(.fractionLength(0...(cents ? 2 : 0))).locale(Locale(identifier: "en_US")))
            return symbol + number.split(separator: ".").map { $0.replacing(",", with: group) }.joined(separator: dec)
        }
    }
    let at: Double
    let pad: Pad?
    let steps: [Step]
    let pay: Pay?
    let pics: [String: String]
    let later, title: String

    private static let file = URL.applicationSupportDirectory.appending(path: "shortcut.json")
    static func read() -> Ask? { (try? Data(contentsOf: file)).flatMap { try? JSONDecoder().decode(Ask.self, from: $0) } }
    /// Empty: signed out or nothing yet, so nothing is left behind.
    static func write(_ text: String) {
        if text.isEmpty { try? FileManager.default.removeItem(at: file); Answered.done(Answered.waiting().compactMap { $0["id"] as? String }); return }
        try? FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
        try? Data(text.utf8).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
}

/// What was answered waits here, one file each, until the page says it saved it.
nonisolated enum Answered {
    private static let folder = URL.applicationSupportDirectory.appending(path: "answered")
    /// A `draft` is a purchase still being asked about. If nobody finishes answering it's saved as it is, 10 minutes later.
    @discardableResult static func add(_ answers: [String: Any], id: String = "es-" + UUID().uuidString, at: Date = .now, draft: Bool = false) throws -> String {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let data = try JSONSerialization.data(withJSONObject: ["id": id, "ts": (at.timeIntervalSince1970 * 1000).rounded(), "answers": answers, "draft": draft])
        try data.write(to: folder.appending(path: id + ".json"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return id
    }
    static func waiting() -> [[String: Any]] {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        return files.compactMap { (try? Data(contentsOf: $0)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
            .filter { $0["draft"] as? Bool != true || ($0["ts"] as? Double ?? 0) < (Date.now.timeIntervalSince1970 - 600) * 1000 }
            .sorted { ($0["ts"] as? Double ?? 0) < ($1["ts"] as? Double ?? 0) }
    }
    static func done(_ ids: [String]) {
        for file in (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] where ids.contains(file.deletingPathExtension().lastPathComponent) {
            try? FileManager.default.removeItem(at: file)
        }
    }
}

/// One answer in Apple's list: its coloured picture, its name and what's left in it.
struct Answer: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Respuesta"
    static let defaultQuery = Answers()
    /// The ones on screen right now.
    @MainActor static var open: [Answer] = []
    let id: String
    let name: String
    let sub: String?
    let picture: Data?
    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(name)", subtitle: sub.map { "\($0)" }, image: picture.map { .init(data: $0) })
    }
}
struct Answers: EntityQuery {
    func suggestedEntities() async throws -> [Answer] { await Answer.open }
    func entities(for ids: [String]) async throws -> [Answer] { await Answer.open.filter { ids.contains($0.id) } }
}

/// "Agregar gasto": asks what the page says, without opening the app.
struct AddExpense: Asker {
    static let title: LocalizedStringResource = "Agregar gasto"
    static let description = IntentDescription("Te hace las preguntas que escogiste en los ajustes de POCKETS y guarda el gasto.")
    static let supportedModes: IntentModes = .background
    /// Your pockets and what's left in them aren't read out with the phone locked.
    static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication
    static var parameterSummary: some ParameterSummary { Summary("Agregar gasto") }

    @Parameter(title: "Monto") var amount: Double?
    @Parameter(title: "Respuesta") var choice: Answer?
    @Parameter(title: "Texto") var text: String?
    @Parameter(title: "Día", kind: .date) var day: Date?

    var asksNumber: IntentParameter<Double?> { $amount }
    var asksChoice: IntentParameter<Answer?> { $choice }
    var asksText: IntentParameter<String?> { $text }
    var asksDay: IntentParameter<Date?> { $day }

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        guard let ask = Ask.read() else { throw Closed.first }
        var answers: [String: Any] = [:], skip: Set<String> = []
        try await run(ask.steps, of: ask, into: &answers, skip: &skip)
        try Answered.add(answers)
        let saved = await Page.shared.saveAnswered() ?? Saved(title: ask.title, amount: "", line: ask.later, say: ask.later)
        return .result(dialog: IntentDialog(full: "\(saved.say)", supporting: "\(saved.title)"), view: SavedCard(saved: saved))
    }
}

var phoneLocked: Bool {
    #if os(iOS)
    !UIApplication.shared.isProtectedDataAvailable
    #else
    false
    #endif
}

/// An action that asks the page's questions, one after another.
nonisolated protocol Asker: AppIntent {
    var asksNumber: IntentParameter<Double?> { get }
    var asksChoice: IntentParameter<Answer?> { get }
    var asksText: IntentParameter<String?> { get }
    var asksDay: IntentParameter<Date?> { get }
}
extension Asker {
    /// `about`: which purchase it is, over each question.
    @MainActor func run(_ steps: [Ask.Step], of ask: Ask, about: String? = nil, into answers: inout [String: Any], skip: inout Set<String>) async throws {
        // Once it's typed, the amount leads the next questions.
        var about = about
        for step in steps where !skip.contains(step.id) {
            let lead = about.map { $0 + ". " } ?? "", dialog = IntentDialog("\(lead + step.ask)")
            switch step.kind {
            case "amount":
                var value = step.id == "amount" ? asksNumber.wrappedValue ?? 0 : 0
                // shortcut: iOS 27's Shortcuts drops what's typed after a decimal comma (16000,5 arrives as 16000), until Apple fixes it.
                while value <= 0 { value = try await asksNumber.requestValue(dialog) }
                if about == nil { about = ask.pad?.text(value) }
                answers[step.id] = String(value)
            case "text":
                let typed = try await asksText.requestValue(dialog), known = step.options?.first { Self.key($0.id) == Self.key(typed) }
                answers[step.id] = known?.name ?? typed
                skip.formUnion(known?.skip ?? [])
                try await run(known?.next ?? [], of: ask, about: about, into: &answers, skip: &skip)
            case "date":
                let day = Calendar.current.dateComponents([.year, .month, .day], from: try await asksDay.requestValue(dialog))
                answers[step.id] = String(format: "%04d-%02d-%02d", day.year ?? 0, day.month ?? 0, day.day ?? 0)
            case "many":
                var left = step.options ?? [], picked: [String] = []
                while left.count > 1 {
                    let one = try await pick(left, of: ask, lead + (picked.isEmpty ? step.ask : step.again ?? step.ask), first: picked.isEmpty ? nil : step.done)
                    if one.id.isEmpty { break }
                    picked.append(one.id)
                    left.removeAll { $0.id == one.id }
                }
                answers[step.id] = picked
            default:
                let one = try await pick(step.options ?? [], of: ask, lead + step.ask)
                answers[step.id] = one.id
                skip.formUnion(one.skip ?? [])
                try await run(one.next ?? [], of: ask, about: about, into: &answers, skip: &skip)
            }
        }
    }

    /// The same as the page's `storeKey`, and accents don't matter.
    static func key(_ name: String) -> String {
        name.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: nil).replacing(/[\d*#_\-\s]+/, with: " ").trimmingCharacters(in: .whitespaces)
    }

    /// Apple's list, as a value and not as `requestDisambiguation`: that one has rows half as tall again. An id can't be empty for iOS, and "none" is: each one goes with its place in front.
    @MainActor private func pick(_ options: [Ask.Choice], of ask: Ask, _ question: String, first: String? = nil) async throws -> Ask.Choice {
        // Nor what's left in each one with the phone locked: Apple Pay on the watch can ask then.
        let today = Calendar.current.isDateInToday(Date(timeIntervalSince1970: ask.at / 1000)) && !phoneLocked
        Answer.open = options.enumerated().map { at, one in
            Answer(id: "\(at):\(one.id)", name: at == 0 ? first ?? one.name : one.name, sub: today ? one.sub : nil, picture: one.of.flatMap { ask.pics[$0] }.flatMap { Data(base64Encoded: $0) })
        }
        let answer = try await asksChoice.requestValue("\(question)")
        guard let at = Int(answer.id.prefix { $0 != ":" }), options.indices.contains(at) else { throw Closed.first }
        return options[at]
    }
}

enum Closed: Error, CustomLocalizedStringResourceConvertible {
    case first
    var localizedStringResource: LocalizedStringResource { "Abre POCKETS una vez y vuelve a intentar." }
}

/// In Shortcuts, Siri, Spotlight and the Action button on its own, without adding anything.
struct PocketsShortcuts: AppShortcutsProvider {
    static let shortcutTileColor: ShortcutTileColor = .blue
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AddExpense(), phrases: ["Agregar gasto en \(.applicationName)", "Anotar un gasto en \(.applicationName)"], shortTitle: "Agregar gasto", systemImageName: "plus")
    }
}

/// What the page says about what it just saved.
struct Saved: Decodable { let title, amount, line, say: String }
struct SavedCard: View {
    let saved: Saved
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            if !saved.amount.isEmpty { Text(saved.amount).font(.system(size: 36, weight: .bold)).minimumScaleFactor(0.5).lineLimit(1) }
            Text(saved.line).font(.body.weight(.medium)).lineLimit(4).minimumScaleFactor(0.8)
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .background(Color.cobalt)
    }
}

extension Page {
    /// Has the page save what was answered, also with the app closed. Nil: it took too long, and it's saved on opening.
    func saveAnswered() async -> Saved? {
        await withCheckedContinuation { done in
            var open = true
            let end: (Saved?) -> Void = { if open { open = false; done.resume(returning: $0) } }
            Task {
                while !ready, open { try? await Task.sleep(for: .milliseconds(50)) }
                let say = try? await web.callAsyncJavaScript("for (let i = 0; i < 80 && !window.pocketsShortcut; i++) await new Promise(r => setTimeout(r, 50)); return window.pocketsShortcut ? await window.pocketsShortcut() : ''", contentWorld: .page) as? String
                end(say.flatMap { try? JSONDecoder().decode(Saved.self, from: Data($0.utf8)) })
            }
            Task { try? await Task.sleep(for: .seconds(6)); end(nil) }
        }
    }
}
