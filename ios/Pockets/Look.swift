import SwiftUI

extension Color {
    /// POCKETS' cobalt.
    static let brand = Color(hex: "#2f4fe0")
    init(hex: String) {
        let n = UInt32(hex.dropFirst(), radix: 16) ?? 0
        self.init(red: Double(n >> 16 & 255) / 255, green: Double(n >> 8 & 255) / 255, blue: Double(n & 255) / 255)
    }
}

/// Apple's symbol for the icons the web app draws itself (ui/icons: `pk:cart`…); an emoji or a letter stays as it is.
struct Badge: View {
    let icon, letter: String
    private static let symbols = ["cart": "cart.fill", "bus": "bus.fill", "plate": "fork.knife", "ticket": "ticket.fill", "bottle": "drop.fill", "home": "house.fill", "gift": "gift.fill", "plane": "airplane", "heart": "heart.fill", "paw": "pawprint.fill", "coffee": "cup.and.saucer.fill", "book": "book.fill"]
    var body: some View {
        Group {
            if icon.hasPrefix("pk:") { Image(systemName: Self.symbols[String(icon.dropFirst(3))] ?? "tag.fill") }
            else { Text(icon.isEmpty ? letter : icon).fontWeight(.bold) }
        }
        .frame(width: 38, height: 38)
        .background(.white.opacity(0.45), in: .circle)
        .accessibilityHidden(true)
    }
}

/// A flat block of colour: content is never glass, only the controls over it are.
struct Tile<Content: View>: View {
    let bg, ink: String
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 4) { content }
            .padding(16)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .foregroundStyle(Color(hex: ink))
            .background(Color(hex: bg), in: .rect(cornerRadius: 24))
            .accessibilityElement(children: .combine)
    }
}

struct Bar: View {
    let part: Double
    var body: some View {
        Capsule().fill(.white.opacity(0.5)).frame(height: 6)
            .overlay(alignment: .leading) { GeometryReader { g in Capsule().fill(.foreground).frame(width: g.size.width * part) } }
            .accessibilityHidden(true)
    }
}

/// The cobalt band at the top of every tab. It runs up under the status bar.
struct Band<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 14) { content }
            .padding(.horizontal, 20).padding(.bottom, 24)
            .frame(maxWidth: .infinity, alignment: .leading)
            .foregroundStyle(.white)
            .background(alignment: .bottom) { UnevenRoundedRectangle(bottomLeadingRadius: 28, bottomTrailingRadius: 28).fill(Color.brand).frame(height: 1400) }
            // Cobalt in light and dark mode: its glass is the dark one in both, so the white text always reads.
            .environment(\.colorScheme, .dark)
    }
}

/// One tab: its band, then its blocks.
struct Page<Top: View, Content: View>: View {
    @ViewBuilder let top: Top
    @ViewBuilder let content: Content
    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                Band { top }
                VStack(alignment: .leading, spacing: 22) { content }.padding(.horizontal, 16)
            }
            .padding(.bottom, 24)
        }
        .background(Color.page)
    }
}

struct Block<Content: View>: View {
    let title: String
    var note = ""
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
                Spacer()
                Text(note).font(.subheadline).foregroundStyle(.secondary)
            }.padding(.horizontal, 4)
            content
        }
    }
}

/// White card with rows and a hairline between them.
struct Card<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(spacing: 0) {
            Group(subviews: content) { rows in
                ForEach(rows) { row in
                    row.padding(.vertical, 12)
                    if row.id != rows.last?.id { Divider() }
                }
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 4)
        .background(Color.card, in: .rect(cornerRadius: 24))
    }
}

struct Row: View {
    let title, sub, amount: String
    var strong = false
    var body: some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).fontWeight(.semibold)
                if !sub.isEmpty { Text(sub).font(.footnote).foregroundStyle(strong ? AnyShapeStyle(.red) : AnyShapeStyle(.secondary)) }
            }
            Spacer(minLength: 12)
            Text(amount).fontWeight(.semibold).monospacedDigit()
        }
        .accessibilityElement(children: .combine)
    }
}
