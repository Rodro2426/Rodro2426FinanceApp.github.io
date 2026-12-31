import AppIntents
import CoreText
import SwiftUI
import WidgetKit

@main
struct PocketsWidgets: WidgetBundle {
    init() {
        // The app's own letters.
        if let font = Bundle.main.url(forResource: "jakarta-latin", withExtension: "woff2") { CTFontManagerRegisterFontsForURL(font as CFURL, .process, nil) }
    }
    var body: some Widget {
        QuickWidget()
        SquaresWidget()
    }
}

nonisolated private let spanish = Locale.preferredLanguages.first?.hasPrefix("es") == true

/// "Anotar rápido": what can be spent today and a button to write an expense down.
struct QuickWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "quick", provider: Days()) { Quick(entry: $0) }
            .configurationDisplayName(spanish ? "Anotar rápido" : "Quick expense")
            .description(spanish ? "Cuánto puedes gastar hoy y un botón para anotar un gasto." : "What you can spend today and a button to add an expense.")
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
    }
}

/// "Tus bolsillos": the pockets with what each has left. Touch one to write an expense down in it.
struct SquaresWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "pockets", provider: Days()) { Squares(entry: $0) }
            .configurationDisplayName(spanish ? "Tus bolsillos" : "Your pockets")
            .description(spanish ? "Lo que le queda a cada uno. Toca uno para anotar un gasto." : "What each one has left. Touch one to add an expense.")
            .supportedFamilies([.systemSmall, .systemMedium])
            .contentMarginsDisabled()
    }
}

// MARK: The days

struct Entry: TimelineEntry {
    let date: Date
    var feed: Feed?
    var day: Feed.Day?
}

/// One entry for each day the app counted ahead; the app asks for new ones whenever something changes.
struct Days: TimelineProvider {
    private static let sample: Entry = {
        let names = spanish ? ["Almuerzo", "Transporte", "Salidas", "Snacks"] : ["Lunch", "Transport", "Going out", "Snacks"]
        let colors = [[0.61, 0.79, 1], [0.79, 0.71, 1], [1, 0.75, 0.54], [0.65, 0.89, 0.7]]
        let day = Feed.Day(at: 0, word: spanish ? "Puedes gastar hoy" : "Safe to spend today", amount: "$38.200", squares: ["$84.000", "$31.500", "$56.000", "$9.400"])
        let squares = zip(names, colors).map { Feed.Square(name: $0, go: "#add", photo: "", icon: "", text: String($0.prefix(1)), back: $1, ink: [0.07, 0.1, 0.19]) }
        return Entry(date: .now, feed: Feed(add: spanish ? "Gasto" : "Expense", today: spanish ? "Hoy" : "Today", squares: squares, days: [day]), day: day)
    }()

    func placeholder(in context: Context) -> Entry { Self.sample }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        let now = entries()[0]
        completion(now.day == nil && context.isPreview ? Self.sample : now)
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) { completion(Timeline(entries: entries(), policy: .never)) }

    private func entries() -> [Entry] {
        guard let feed = Feed.read(), let last = feed.days.last else { return [Entry(date: .now)] }
        let today = Calendar.current.startOfDay(for: .now)
        let days = feed.days.filter { $0.date >= today }.map { Entry(date: $0.date, feed: feed, day: $0) }
        // A week without opening the app: better to say so than to show an old number.
        let end = Calendar.current.date(byAdding: .day, value: 1, to: last.date) ?? last.date
        return days + [Entry(date: end)]
    }
}

// MARK: The drawings

struct Quick: View {
    let entry: Entry
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode

    var body: some View {
        Group {
            if let feed = entry.feed, let day = entry.day {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(day.word).font(.jakarta(13, .medium)).minimumScaleFactor(0.7)
                            Text(day.amount).font(.jakarta(family == .systemSmall ? 30 : 34, .heavy)).tracking(-0.8).minimumScaleFactor(0.5).privacySensitive()
                        }
                        .accessibilityElement(children: .combine)
                        if family != .systemSmall { Spacer(minLength: 8); Mark(size: 26) }
                    }
                    Spacer(minLength: 6)
                    HStack(spacing: 8) {
                        Button(intent: OpenPockets("#add")) {
                            Label(feed.add, systemImage: "plus").labelStyle(Tight()).font(.jakarta(15, .bold))
                                .foregroundStyle(mode == .fullColor ? Color.cobalt : .white)
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                                .background(mode == .fullColor ? .white : .white.opacity(0.2), in: .rect(cornerRadius: 16, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        if family != .systemSmall {
                            ForEach(feed.squares.prefix(3).indices, id: \.self) { Tile(square: feed.squares[$0]).frame(width: 64) }
                        }
                    }
                    .frame(height: family == .systemSmall ? 46 : 58)
                }
                .lineLimit(1).foregroundStyle(.white).padding(16)
            } else { Invite() }
        }
        .containerBackground(for: .widget) { LinearGradient(stops: [.init(color: .cobalt, location: 0.6), .init(color: Color(red: 0.33, green: 0.27, blue: 0.91), location: 1)], startPoint: .topLeading, endPoint: .bottomTrailing) }
    }
}

struct Squares: View {
    let entry: Entry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            if let feed = entry.feed, let day = entry.day {
                if family == .systemSmall {
                    let two = [0, 1]
                    VStack(spacing: 7) { ForEach(two, id: \.self) { row in HStack(spacing: 7) { ForEach(two, id: \.self) { tile(feed, day, row * 2 + $0) } } } }.padding(9)
                } else {
                    VStack(spacing: 9) {
                        HStack(alignment: .firstTextBaseline, spacing: 5) {
                            Text(feed.today.isEmpty ? day.word : feed.today).font(.jakarta(13, .medium))
                            Text(day.amount).font(.jakarta(19, .heavy)).tracking(-0.4).minimumScaleFactor(0.6).privacySensitive()
                            Spacer(minLength: 8)
                            Mark(size: 22).alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 }
                        }
                        .lineLimit(1).foregroundStyle(.white).padding(.horizontal, 4).accessibilityElement(children: .combine)
                        HStack(spacing: 7) { ForEach(0..<4, id: \.self) { tile(feed, day, $0) } }
                    }
                    .padding(13)
                }
            } else { Invite() }
        }
        .containerBackground(Color(red: 0.055, green: 0.08, blue: 0.19), for: .widget)
    }
    /// With fewer than four pockets the place stays empty, so the others keep their size.
    @ViewBuilder private func tile(_ feed: Feed, _ day: Feed.Day, _ i: Int) -> some View {
        if i < feed.squares.count, i < day.squares.count { Tile(square: feed.squares[i], amount: day.squares[i]) } else { Color.clear }
    }
}

struct Tile: View {
    let square: Feed.Square
    var amount: String?
    @Environment(\.widgetRenderingMode) private var mode

    var body: some View {
        // Tinted or clear Home Screen: iOS takes the colours out, so the squares become soft glass with white on top.
        let full = mode == .fullColor
        Button(intent: OpenPockets(square.go)) {
            VStack(spacing: 1) {
                mark.frame(height: 20).padding(.bottom, 1)
                Text(square.name).font(.jakarta(11, .bold)).minimumScaleFactor(0.7)
                if let amount { Text(amount).font(.jakarta(11, .semibold)).minimumScaleFactor(0.6).privacySensitive() }
            }
            .lineLimit(1).padding(.horizontal, 5)
            .foregroundStyle(full ? square.ink.color : .white)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(full ? square.back.color : .white.opacity(0.18), in: .rect(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
    }
    @ViewBuilder private var mark: some View {
        if let photo = image(square.photo) { photo.resizable().scaledToFill().frame(width: 20, height: 20).clipShape(.circle).accessibilityHidden(true) }
        else if let icon = image(square.icon) { icon.renderingMode(.template).resizable().scaledToFit().accessibilityHidden(true) }
        else { Text(square.text).font(.jakarta(15, .heavy)).accessibilityHidden(true) }
    }
    private func image(_ text: String) -> Image? { Data(base64Encoded: text).flatMap { $0.isEmpty ? nil : UIImage(data: $0) }.map { Image(uiImage: $0) } }
}

/// Before the first time, after signing out, or a week without opening the app.
struct Invite: View {
    var body: some View {
        VStack(alignment: .leading) {
            Mark(size: 28)
            Spacer()
            Text(spanish ? "Abre POCKETS para ver tus números" : "Open POCKETS to see your numbers").font(.jakarta(14, .bold)).minimumScaleFactor(0.8)
        }
        .foregroundStyle(.white).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading).padding(16)
    }
}

struct Mark: View {
    let size: CGFloat
    var body: some View { Image("Mark").resizable().widgetAccentedRenderingMode(.fullColor).scaledToFit().frame(width: size, height: size).accessibilityHidden(true) }
}

private struct Tight: LabelStyle {
    func makeBody(configuration: Configuration) -> some View { HStack(spacing: 6) { configuration.icon; configuration.title } }
}
private extension Color { static let cobalt = Color(red: 47 / 255, green: 79 / 255, blue: 224 / 255) }
private extension [Double] { var color: Color { count == 3 ? Color(red: self[0], green: self[1], blue: self[2]) : .gray } }
private extension Font { static func jakarta(_ size: CGFloat, _ weight: Weight) -> Font { .custom("Plus Jakarta Sans", fixedSize: size).weight(weight) } }
