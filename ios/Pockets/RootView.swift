import SwiftUI
import UniformTypeIdentifiers

struct RootView: View {
    @Environment(Store.self) private var store
    @State private var adding = false

    var body: some View {
        @Bindable var store = store
        tabs
            .sheet(isPresented: $adding) { AddExpense() }
            .alert(store.problem ?? "", isPresented: .init(get: { store.problem != nil }, set: { if !$0 { store.problem = nil } })) { Button("OK") {} }
    }

    /// Apple's own tab bar: its glass, its size and its animations come from the system.
    private var tabs: some View {
        TabView {
            Tab(store.t("Home screen"), systemImage: "house") { HomeView() }
            Tab(store.t("Accounts"), systemImage: "wallet.bifold") { AccountsView() }
            Tab(store.t("Budget"), systemImage: "chart.pie") { BudgetView() }
            Tab(store.t("Calendar"), systemImage: "calendar") { CalendarView() }
        }
        #if os(iOS)
        // The bar shrinks while scrolling down, and what's safe to spend stays in sight beside it.
        .tabBarMinimizeBehavior(.onScrollDown)
        .tabViewBottomAccessory { SafeBar(adding: $adding) }
        #else
        .safeAreaInset(edge: .bottom) { SafeBar(adding: $adding).padding(.vertical, 8).glassEffect(.regular.interactive(), in: .capsule).padding(.horizontal, 16).padding(.bottom, 8) }
        #endif
    }
}

/// The glass pill over the tab bar: this week's money, and the button to add an expense.
struct SafeBar: View {
    @Environment(Store.self) private var store
    @Binding var adding: Bool
    var body: some View {
        let week = store.view.safe[1]
        HStack {
            VStack(alignment: .leading, spacing: 0) {
                Text(store.t("Safe to spend this week")).font(.caption).foregroundStyle(.secondary)
                Text(week.amount).font(.headline).monospacedDigit().contentTransition(.numericText())
            }
            .accessibilityElement(children: .combine)
            Spacer()
            Button(store.t("Add expense"), systemImage: "plus") { adding = true }
                .labelStyle(.iconOnly).font(.title3.bold())
                .frame(width: 44, height: 44).contentShape(.rect)
                .buttonStyle(.plain).foregroundStyle(.tint)
        }
        .padding(.leading, 18).padding(.trailing, 6)
        .animation(.snappy, value: week.amount)
    }
}

struct HomeView: View {
    @Environment(Store.self) private var store
    @State private var face = "week"
    @State private var importing = false
    @Namespace private var glass

    var body: some View {
        let v = store.view, now = v.safe.first { $0.id == face } ?? v.safe[1]
        Page {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(v.date).font(.subheadline)
                    Text(v.name.isEmpty ? store.t("Hi") : store.t("Hi, \(v.name)")).font(.title.bold())
                }
                Spacer()
                Menu {
                    Button(store.t("Bring my data from a backup"), systemImage: "square.and.arrow.down") { importing = true }
                } label: {
                    Image(systemName: "ellipsis").font(.title3.bold()).frame(width: 44, height: 44).glassEffect(.regular.interactive(), in: .circle)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(store.t("More"))
            }
            faces
            VStack(spacing: 4) {
                Text(store.t("Safe to spend")).font(.headline)
                Text(now.amount).font(.system(size: 54, weight: .bold)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1).contentTransition(.numericText())
                Text(now.sub).font(.subheadline)
                ProgressView(value: now.part).tint(now.over ? .red : .white).padding(.top, 10).accessibilityHidden(true)
            }
            .frame(maxWidth: .infinity)
            .accessibilityElement(children: .combine)
        } content: {
            Block(title: store.t("Your pockets")) {
                PocketGrid(pockets: v.pockets)
            }
            if !v.coming.isEmpty {
                Block(title: store.t("Coming up"), note: v.toPay) {
                    Card { ForEach(v.coming.prefix(3)) { Row(title: $0.name, sub: $0.when, amount: $0.amount, strong: $0.late) } }
                }
            }
            Block(title: store.t("Recent")) {
                ForEach(v.recent.prefix(5)) { day in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(day.title).font(.subheadline.weight(.semibold)).foregroundStyle(.secondary).padding(.horizontal, 4)
                        Card {
                            ForEach(day.rows) { row in
                                Row(title: row.title, sub: row.sub, amount: row.amount).contentShape(.rect)
                                    .contextMenu { if !row.income { Button(store.t("Delete"), systemImage: "trash", role: .destructive) { withAnimation { store.deleteExpense(row.id) } } } }
                            }
                        }
                    }
                }
            }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { if case .success(let url) = $0 { store.restore(url) } }
    }

    /// Today, week or month: one piece of glass that flows to the one picked.
    private var faces: some View {
        GlassEffectContainer(spacing: 12) {
            HStack(spacing: 4) {
                ForEach(store.view.safe) { f in
                    Button { withAnimation(.bouncy) { face = f.id } } label: {
                        Text(f.title).font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity, minHeight: 44).contentShape(.capsule)
                    }
                    .buttonStyle(.plain)
                    .modifier(Picked(on: face == f.id, glass: glass))
                    .accessibilityAddTraits(face == f.id ? .isSelected : [])
                }
            }
        }
        .padding(4).background(.black.opacity(0.18), in: .capsule)
        .sensoryFeedback(.selection, trigger: face)
    }

    private struct Picked: ViewModifier {
        let on: Bool
        let glass: Namespace.ID
        func body(content: Content) -> some View {
            if on { content.glassEffect(.regular.interactive(), in: .capsule).glassEffectID("face", in: glass) } else { content }
        }
    }
}

/// Two by two; a last one alone takes the whole width. One per line with the biggest text sizes.
struct PocketGrid: View {
    let pockets: [Snapshot.Pocket]
    @Environment(\.dynamicTypeSize) private var text
    var body: some View {
        let perRow = text.isAccessibilitySize ? 1 : 2
        VStack(spacing: 12) {
            ForEach(Array(stride(from: 0, to: pockets.count, by: perRow)), id: \.self) { i in
                HStack(spacing: 12) { ForEach(pockets[i..<min(i + perRow, pockets.count)]) { PocketTile(pocket: $0) } }.fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

struct PocketTile: View {
    let pocket: Snapshot.Pocket
    var body: some View {
        Tile(bg: pocket.bg, ink: pocket.ink) {
            HStack(spacing: 8) { Badge(icon: pocket.icon, letter: pocket.letter); Text(pocket.name).font(.subheadline.bold()).lineLimit(2) }
            Text(pocket.left).font(.title2.bold()).monospacedDigit().minimumScaleFactor(0.6).lineLimit(1).contentTransition(.numericText()).padding(.top, 6)
            Text(pocket.sub).font(.footnote.weight(.medium))
            Bar(part: pocket.part).padding(.top, 6)
        }
    }
}
