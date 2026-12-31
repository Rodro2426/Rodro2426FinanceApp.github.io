import AppIntents
import SwiftUI

/// "Agregar compra de Apple Pay": Wallet's automation runs it when you pay, with what it knows about the purchase.
/// The page prepared the rest (app/src/lib/shortcut.ts, payMenu) and saves it (savePurchase).
struct AddPurchase: Asker {
    static let title: LocalizedStringResource = "Agregar compra de Apple Pay"
    static let description = IntentDescription("Anota en POCKETS lo que pagas con Apple Pay. Lo llama la automatización de Wallet.")
    static let supportedModes: IntentModes = .background
    /// Paying with the watch leaves the phone locked, and the purchase can't be lost: what's left in each pocket isn't shown then.
    static let authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
    /// The answers are listed too: Shortcuts skips, without a word, the question of a parameter that isn't here.
    static var parameterSummary: some ParameterSummary {
        Summary("Agregar compra de \(\.$paid) en \(\.$store) con \(\.$card)") { \.$choice; \.$text; \.$day }
    }

    /// As text: it carries its currency ("$ 25.000", "US$ 12,50").
    @Parameter(title: "Monto") var paid: String?
    @Parameter(title: "Comercio") var store: String?
    @Parameter(title: "Tarjeta") var card: String?
    @Parameter(title: "Número") var number: Double?
    @Parameter(title: "Respuesta") var choice: Answer?
    @Parameter(title: "Texto") var text: String?
    @Parameter(title: "Día", kind: .date) var day: Date?
    var asksNumber: IntentParameter<Double?> { $number }
    var asksChoice: IntentParameter<Answer?> { $choice }
    var asksText: IntentParameter<String?> { $text }
    var asksDay: IntentParameter<Date?> { $day }

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        guard let ask = Ask.read(), let pay = ask.pay else { throw Closed.first }
        let paid = paid ?? "", store = store ?? "", card = card ?? "", now = Date.now
        func say(_ saved: Saved) -> some IntentResult & ProvidesDialog & ShowsSnippetView { .result(dialog: IntentDialog(full: "\(saved.say)", supporting: "\(saved.title)"), view: SavedCard(saved: saved)) }
        // Run by hand to try it out: there is no purchase.
        guard paid.contains(where: { ("1"..."9").contains($0) }) else { return say(Saved(title: "POCKETS", amount: "", line: pay.test, say: pay.test)) }
        guard pay.isHome(paid) else { return say(Saved(title: "POCKETS", amount: paid, line: pay.foreign, say: pay.foreign)) }
        var answers: [String: Any] = ["paid": paid, "store": store, "card": card]
        // Written down before asking: closing the questions doesn't lose it.
        let id = try Answered.add(answers, at: now, draft: true)
        let known = store.isEmpty ? nil : pay.stores.first { Self.key($0.id) == Self.key(store) }, about = store.isEmpty ? paid : "\(store), \(paid)"
        var skip = Set(known?.skip ?? [])
        do {
            if let acct = pay.acct, !pay.knows(card) { try await run([acct], of: ask, about: about, into: &answers, skip: &skip) }
            try await run(known?.next ?? [], of: ask, about: about, into: &answers, skip: &skip)
            try await run(pay.steps, of: ask, about: about, into: &answers, skip: &skip)
        } catch { /* closed halfway: it's saved with what was answered */ }
        try Answered.add(answers, id: id, at: now)
        guard var saved = await Page.shared.saveAnswered() else { return say(Saved(title: ask.title, amount: paid, line: ask.later, say: ask.later)) }
        if phoneLocked { saved = Saved(title: saved.title, amount: saved.amount, line: store, say: saved.title) }
        return say(saved)
    }
}

nonisolated extension Ask.Pay {
    /// In your currency, the way this phone writes it: "$" is pesos on a Colombian phone and dollars on an American one.
    func isHome(_ paid: String) -> Bool {
        let sign = paid.filter { !$0.isNumber && !$0.isWhitespace && !".,'’-−".contains($0) }.uppercased(), format = NumberFormatter()
        format.numberStyle = .currency; format.currencyCode = home
        return sign.isEmpty || sign == home || sign == format.currencySymbol.filter { !$0.isWhitespace && $0 != "." }.uppercased()
    }
    /// The same as the page's `cardAccount`: linked before, or with an account's name in it.
    func knows(_ card: String) -> Bool {
        let card = card.trimmingCharacters(in: .whitespaces)
        if card.isEmpty { return false }
        return cards.contains(card) || names.contains { card.localizedCaseInsensitiveContains($0) || $0.localizedCaseInsensitiveContains(card) }
    }
}
