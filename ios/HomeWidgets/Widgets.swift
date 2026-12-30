import SwiftUI
import WidgetKit

/// The twelve widgets, in the order they show when you add one.
enum Kind: String, CaseIterable, Sendable {
    case safe, plus, pockets, bills, quick, pay, cards, goals, people, worth, spend, streak
    @MainActor @ViewBuilder func view(_ s: Snap, _ size: Size, typed: String = "", into: String? = nil, saved: String? = nil) -> some View {
        switch self {
        case .safe: SafeView(s: s, size: size)
        case .plus: PlusView(s: s)
        case .pockets: PocketsView(s: s, size: size)
        case .bills: BillsView(s: s, size: size)
        case .quick: QuickView(s: s, size: size, typed: typed, into: into, saved: saved)
        case .pay: PayView(s: s, size: size)
        case .cards: CardsView(s: s, size: size)
        case .goals: GoalsView(s: s, size: size)
        case .people: PeopleView(s: s, size: size)
        case .worth: WorthView(s: s, size: size)
        case .spend: SpendView(s: s, size: size)
        case .streak: StreakView(s: s, size: size)
        }
    }
    /// The + is only a button, so it only comes small.
    var sizes: [Size] { self == .plus ? [.small] : Size.allCases }
    /// Where the small one takes you: it's one single touch.
    var opens: String { switch self { case .safe: "home"; case .pockets: "budget"; case .bills, .streak: "calendar"; case .quick, .plus: "add"; case .pay: "home"; case .cards, .worth: "accounts"; case .goals: "budget"; case .people: "friends"; case .spend: "insights" } }
}

#if !DRAWING
struct Entry: TimelineEntry { var date: Date; var snap: Snap?; var typed = ""; var into: String?; var saved: String?; var touched = Touched() }

struct Days: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, snap: Store.sample) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now, snap: context.isPreview ? Store.sample : now() ?? Store.sample)) }
    /// One entry per day the app left, each starting at its midnight: "today" is right in the morning without opening it.
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX")
        let today = Calendar.current.startOfDay(for: .now), left = Store.waiting()
        let touched = Touched(paid: Set(left.filter { $0.kind == "paid" }.compactMap(\.ref)), expenses: left.filter { $0.kind == "expense" || $0.kind == "often" }.count, days: Set(left.filter { $0.kind != "paid" }.map { Self.key(Date(timeIntervalSince1970: $0.ts / 1000)) }))
        let recent = left.last(where: { $0.kind == "often" && Date().timeIntervalSince1970 * 1000 - $0.ts < 60_000 })?.ref
        var all = Store.days().compactMap { s in f.date(from: s.date).map { (max($0, .now), $0, s) } }.filter { $0.1 >= today }
            .map { Entry(date: $0.0, snap: $0.2, typed: Store.typed, into: Store.into, saved: recent, touched: touched) }
        if all.isEmpty { all = [Entry(date: .now, snap: now())] }
        completion(Timeline(entries: all, policy: recent == nil ? .atEnd : .after(.now.addingTimeInterval(60))))
    }
    private func now() -> Snap? { Store.days().last(where: { $0.date <= Self.key(.now) }) ?? Store.days().first }
    private static func key(_ d: Date) -> String { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "en_US_POSIX"); return f.string(from: d) }
}

/// Puts one of them in the frame it's given.
struct Shell: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    @Environment(\.widgetRenderingMode) private var mode
    var kind: Kind, entry: Entry
    private var size: Size {
        if #available(iOS 27.0, *), family == .systemExtraLargePortrait { return .full }
        switch family { case .systemSmall: return .small; case .systemMedium: return .medium; default: return .large }
    }
    var body: some View {
        let look = Look(night: scheme == .dark, mono: mode != .fullColor)
        Group {
            if let s = entry.snap { kind.view(s, size, typed: entry.typed, into: entry.into, saved: entry.saved) } else { Text("Pockets").jak(15, .heavy, look.ink).frame(maxWidth: .infinity, maxHeight: .infinity) }
        }
        .environment(\.look, look).environment(\.touched, entry.touched).dynamicTypeSize(.large)
        .containerBackground(for: .widget) { look.page }
        .widgetURL(URL(string: "pocketsapp://open/\(kind.opens)"))
    }
}

private var sizes: [WidgetFamily] {
    if #available(iOS 27.0, *) { [.systemSmall, .systemMedium, .systemLarge, .systemExtraLargePortrait] } else { [.systemSmall, .systemMedium, .systemLarge] }
}
@MainActor private func make(_ k: Kind, _ name: LocalizedStringKey, _ about: LocalizedStringKey) -> some WidgetConfiguration {
    StaticConfiguration(kind: "pockets.\(k.rawValue)", provider: Days()) { Shell(kind: k, entry: $0) }
        .configurationDisplayName(name).description(about).supportedFamilies(k == .plus ? [.systemSmall] : sizes).contentMarginsDisabled()
}

struct SafeWidget: Widget { var body: some WidgetConfiguration { make(.safe, "Safe to spend", "What you can spend today, and how the week is going.") } }
struct PlusWidget: Widget { var body: some WidgetConfiguration { make(.plus, "New expense", "One touch and you're writing it down.") } }
struct PocketsWidget: Widget { var body: some WidgetConfiguration { make(.pockets, "Your pockets", "See what's left in each pocket.") } }
struct BillsWidget: Widget { var body: some WidgetConfiguration { make(.bills, "Left to pay", "The next bills, with their day.") } }
struct QuickWidget: Widget { var body: some WidgetConfiguration { make(.quick, "Add an expense", "Write it down without opening Pockets.") } }
struct PayWidget: Widget { var body: some WidgetConfiguration { make(.pay, "Until payday", "The days left, and how much a day gets you there.") } }
struct CardsWidget: Widget { var body: some WidgetConfiguration { make(.cards, "Your cards", "How much to pay and before when.") } }
struct GoalsWidget: Widget { var body: some WidgetConfiguration { make(.goals, "Your goals", "Fill them one coin at a time.") } }
struct PeopleWidget: Widget { var body: some WidgetConfiguration { make(.people, "With friends", "Who owes you and who you owe.") } }
struct WorthWidget: Widget { var body: some WidgetConfiguration { make(.worth, "Your money", "Everything you have, and whether it's growing.") } }
struct SpendWidget: Widget { var body: some WidgetConfiguration { make(.spend, "Where it went", "Your month, cut into pieces.") } }
struct StreakWidget: Widget { var body: some WidgetConfiguration { make(.streak, "Your streak", "The days in a row you've noted, and today's to mark.") } }

@main struct PocketsWidgets: WidgetBundle {
    var body: some Widget {
        SafeWidget(); PlusWidget(); PocketsWidget(); BillsWidget(); QuickWidget(); PayWidget()
        More().body
    }
}
/// A bundle takes ten at most, so the rest come in their own.
struct More: WidgetBundle { var body: some Widget { CardsWidget(); GoalsWidget(); PeopleWidget(); WorthWidget(); SpendWidget(); StreakWidget() } }
#endif
