import SwiftUI

struct AccountsView: View {
    @Environment(Store.self) private var store
    var body: some View {
        let v = store.view
        Page {
            Text(store.t("Accounts")).font(.title.bold())
            Figure(title: store.t("Net worth"), amount: v.worth, left: (store.t("You have"), v.have), right: (store.t("You owe"), v.owe))
        } content: {
            ForEach(v.accounts) { group in
                Block(title: group.title, note: group.total) {
                    ForEach(group.rows) { a in
                        Tile(bg: a.bg, ink: a.ink) {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) { Text(a.name).font(.headline); Text(a.kind).font(.footnote.weight(.medium)) }
                                Spacer()
                                Text(a.amount).font(.title3.bold()).monospacedDigit()
                            }
                            if let part = a.part { Bar(part: part).padding(.top, 8) }
                        }
                    }
                }
            }
        }
    }
}

struct BudgetView: View {
    @Environment(Store.self) private var store
    var body: some View {
        let v = store.view
        Page {
            Text(store.t("Budget")).font(.title.bold())
            Figure(title: store.t(v.freeUnder ? "Planned over your income" : "Not assigned yet"), amount: v.free, left: (store.t("Income"), v.income), right: (store.t("Planned"), v.plan))
        } content: {
            Block(title: store.t("Your pockets")) {
                PocketGrid(pockets: v.pockets)
            }
            if !v.goals.isEmpty {
                Block(title: store.t("Savings goals")) {
                    ForEach(v.goals) { g in
                        Tile(bg: g.bg, ink: g.ink) {
                            HStack { Text(g.name).font(.headline); Spacer(); Text(g.part, format: .percent.precision(.fractionLength(0))).font(.headline) }
                            Bar(part: g.part).padding(.vertical, 6)
                            Text("\(g.saved) \(g.target)").font(.footnote.weight(.medium))
                        }
                    }
                }
            }
        }
    }
}

struct CalendarView: View {
    @Environment(Store.self) private var store
    var body: some View {
        let v = store.view
        Page {
            Text(store.t("Calendar")).font(.title.bold())
            Figure(title: store.t("Left to pay this month"), amount: v.toPay)
        } content: {
            ForEach(v.fixed) { group in
                Block(title: group.title, note: group.total) {
                    Card {
                        ForEach(group.rows) { bill in
                            HStack(spacing: 12) {
                                Text(bill.day, format: .number).font(.headline).monospacedDigit().frame(width: 40, height: 40)
                                    .foregroundStyle(Color(hex: bill.ink)).background(Color(hex: bill.bg), in: .rect(cornerRadius: 12)).accessibilityHidden(true)
                                Row(title: bill.name, sub: bill.when, amount: bill.amount, strong: bill.late)
                                if !bill.paid {
                                    Button(store.t(bill.income ? "It arrived" : "Mark as paid"), systemImage: "checkmark") { withAnimation { store.markPaid(bill.id) } }
                                        .labelStyle(.iconOnly).fontWeight(.bold).foregroundStyle(.tint).buttonStyle(.glass).buttonBorderShape(.circle)
                                } else { Image(systemName: "checkmark.circle.fill").foregroundStyle(.green).font(.title3).accessibilityHidden(true) }
                            }
                        }
                    }
                }
            }
        }
        .sensoryFeedback(.success, trigger: v.toPay)
    }
}

/// The band's big number, with two smaller ones under it.
struct Figure: View {
    let title, amount: String
    var left: (String, String)?
    var right: (String, String)?
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.subheadline)
            Text(amount).font(.system(size: 40, weight: .bold)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1).contentTransition(.numericText())
        }.accessibilityElement(children: .combine)
        if let left, let right {
            HStack(spacing: 10) { small(left); small(right) }
        }
    }
    private func small(_ x: (String, String)) -> some View {
        VStack(alignment: .leading, spacing: 2) { Text(x.0).font(.footnote); Text(x.1).font(.headline).monospacedDigit().minimumScaleFactor(0.7).lineLimit(1) }
            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(.white.opacity(0.14), in: .rect(cornerRadius: 18))
            .accessibilityElement(children: .combine)
    }
}
