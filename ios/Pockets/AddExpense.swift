import SwiftUI

/// A sheet with the system's glass: amount, what it was, pocket and account.
struct AddExpense: View {
    @Environment(Store.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var typed = ""
    @State private var note = ""
    @State private var pocket = ""
    @AppStorage("lastAccount") private var account = ""
    @FocusState private var typing: Bool

    private var accounts: [Snapshot.Account] { store.view.accounts.flatMap(\.rows) }
    private var amount: Double { Self.number(typed, decimals: store.view.decimals) }

    /// "20.000" is twenty thousand where there are no cents; elsewhere the last "." or "," starts the cents.
    static func number(_ text: String, decimals: Int) -> Double {
        let kept = text.filter { $0.isASCII && ($0.isNumber || $0 == "." || $0 == ",") }
        guard decimals > 0, let mark = kept.lastIndex(where: { $0 == "." || $0 == "," }), kept[mark...].count <= decimals + 1 else { return Double(kept.filter(\.isNumber)) ?? 0 }
        return Double(kept[..<mark].filter(\.isNumber) + "." + kept[mark...].dropFirst()) ?? 0
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(spacing: 4) {
                        Text(store.view.symbol)
                        TextField("", text: $typed, prompt: Text("0")).amountKeyboard().focused($typing).accessibilityLabel(store.t("Amount"))
                    }.font(.system(size: 44, weight: .bold)).monospacedDigit()
                    TextField("", text: $note, prompt: Text(store.t("What was it?"))).accessibilityLabel(store.t("What was it?"))
                }
                Section {
                    Picker(store.t("Pocket"), selection: $pocket) {
                        ForEach(store.view.pockets) { Text($0.name).tag($0.id) }
                        Text(store.t("No pocket")).tag("")
                    }
                    Picker(store.t("Account"), selection: $account) { ForEach(accounts) { Text($0.name).tag($0.id) } }
                }
            }
            .formStyle(.grouped)
            .navigationTitle(store.t("Add expense"))
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button(store.t("Cancel"), systemImage: "xmark") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(store.t("Save"), systemImage: "checkmark") { if store.addExpense(amount, pocket: pocket, account: account, note: note) { dismiss() } }
                        .disabled(amount <= 0 || account.isEmpty)
                }
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear {
            pocket = store.view.pockets.first?.id ?? ""
            if !accounts.contains(where: { $0.id == account }) { account = accounts.first?.id ?? "" }
            typing = true
        }
    }
}
